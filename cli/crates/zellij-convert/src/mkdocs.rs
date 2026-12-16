//! MkDocs.
//!
//! Resolve local configuration, navigation and snippets before emitting pages.

mod config;
mod snippets;

use camino::{Utf8Path, Utf8PathBuf};
use config::invalid;
use serde_yaml_ng::Value;
use walkdir::WalkDir;
use zellij_core::{Result, files};

use crate::model::{DocTree, Entry};
use crate::{Confidence, Conversion, ConvertOptions, Converter, emit::emit};

fn navigation(value: Option<&Value>) -> Result<Vec<Entry>> {
    match value {
        None | Some(Value::Null) => Ok(Vec::new()),
        Some(Value::Sequence(entries)) => parse_entries(entries, "nav", 0),
        _ => Err(invalid("nav must be a list of pages or groups")),
    }
}

fn parse_entries(entries: &[Value], location: &str, depth: usize) -> Result<Vec<Entry>> {
    if depth > 64 {
        return Err(invalid(format!("{location}: navigation exceeds 64 groups")));
    }
    entries
        .iter()
        .enumerate()
        .map(|(index, value)| {
            let at = format!("{location}[{index}]");
            let (label, target) = match value {
                Value::String(_) => (None, value),
                Value::Mapping(map) if map.len() == 1 => {
                    let (key, target) = map.iter().next().unwrap();
                    let Value::String(label) = key else {
                        return Err(invalid(format!("{at}: expected a text label")));
                    };
                    if label.trim().is_empty() {
                        return Err(invalid(format!("{at}: expected a nonempty label")));
                    }
                    (Some(label.clone()), target)
                }
                _ => {
                    return Err(invalid(format!(
                        "{at}: expected a page path or exactly one labelled entry"
                    )));
                }
            };
            match target {
                Value::String(path) if !path.trim().is_empty() => {
                    // Labelled website navigation can lead outside the docs
                    // prefix. These are report-only links, never local reads.
                    if path.starts_with("http://")
                        || path.starts_with("https://")
                        || (label.is_some()
                            && (path.starts_with('/')
                                || path.ends_with('/')
                                || path.starts_with('#')
                                || path.starts_with("mailto:")))
                    {
                        return Ok(Entry::Foreign {
                            label: label.unwrap_or_else(|| path.clone()),
                            target: path.clone(),
                        });
                    }
                    let source = Utf8PathBuf::from(path.strip_prefix("./").unwrap_or(path));
                    files::relative_path(&source).map_err(|e| invalid(format!("{at}: {e}")))?;
                    if !crate::is_markdown(&source) {
                        return Err(invalid(format!(
                            "{at}: expected a Markdown page or a website link"
                        )));
                    }
                    Ok(Entry::Page { label, source })
                }
                Value::Sequence(items) => Ok(Entry::Group {
                    label: label.expect("unlabelled entries are strings"),
                    items: parse_entries(items, &at, depth + 1)?,
                }),
                _ => Err(invalid(format!(
                    "{at}: expected a nonempty page path or a list of child entries"
                ))),
            }
        })
        .collect()
}

fn config_path(source: &Utf8Path) -> Option<Utf8PathBuf> {
    ["mkdocs.yml", "mkdocs.yaml"]
        .iter()
        .map(|name| source.join(name))
        .find(|path| path.exists())
}

pub struct MkDocs;

impl Converter for MkDocs {
    fn id(&self) -> &'static str {
        "mkdocs"
    }

    fn label(&self) -> &'static str {
        "MkDocs — mkdocs.yml with a nav tree"
    }

    fn detect(&self, source: &Utf8Path) -> Confidence {
        if config_path(source).is_some() {
            // Its own configuration file, by name. Nothing else looks like this.
            Confidence::CERTAIN
        } else if source.join("docs").join("index.md").exists() {
            // A `docs/` folder with an index is the MkDocs default layout, but
            // it is also what half the repositories on the internet look like.
            Confidence::LIKELY
        } else {
            Confidence::NONE
        }
    }

    fn convert(
        &self,
        source: &Utf8Path,
        options: &ConvertOptions,
    ) -> zellij_core::Result<Conversion> {
        let config = config_path(source).ok_or_else(|| zellij_core::Error::UnknownFormat {
            path: source.to_owned(),
        })?;

        let parsed = config::load(source, config.file_name().unwrap())?;
        let nav = navigation(parsed.get("nav"))?;
        let docs_dir = config::string(&parsed, "docs_dir")?.unwrap_or("docs");
        let root = config::local_path(source, docs_dir)?;
        if !root.is_dir() {
            return Err(invalid(format!(
                "docs_dir {docs_dir} is missing or is not a directory"
            )));
        }
        let mut notes = Vec::new();
        let snippet_options = config::inventory(&parsed, &mut notes)?;
        let mut tree = DocTree {
            output_sources: Default::default(),
            site_name: config::string(&parsed, "site_name")?.map(str::to_owned),
            description: config::string(&parsed, "site_description")?.map(str::to_owned),
            root: root.clone(),
            nav,
            routes: Default::default(),
            orphans: Vec::new(),
        };

        // A config with no `nav:` is legal — MkDocs then derives one from the
        // folder. Deriving the same way is better than converting nothing.
        let derived = tree.nav.is_empty();
        let listed: std::collections::BTreeSet<_> = tree.pages().into_iter().cloned().collect();
        for entry in WalkDir::new(&root)
            .sort_by_file_name()
            .into_iter()
            .filter_entry(|e| {
                e.depth() == 0
                    || !e
                        .file_name()
                        .eq_ignore_ascii_case(std::ffi::OsStr::new(".git"))
            })
        {
            let entry = entry.map_err(|e| invalid(format!("cannot read docs_dir: {e}")))?;
            if entry.file_type().is_dir() {
                continue;
            }
            let path = Utf8Path::from_path(entry.path())
                .ok_or_else(|| invalid("docs_dir contains a non-UTF-8 path"))?;
            if !crate::is_markdown(path)
                || path
                    .extension()
                    .is_some_and(|ext| ext.eq_ignore_ascii_case("mdx"))
            {
                continue;
            }

            let Ok(relative) = path.strip_prefix(&root) else {
                continue;
            };
            // Navigation, emitted paths and URL lookup use portable '/'
            // separators. Native Windows walk paths must not be reported as
            // distinct orphans or generate backslash-containing output names.
            let relative = Utf8PathBuf::from(
                relative
                    .components()
                    .map(|part| part.as_str())
                    .collect::<Vec<_>>()
                    .join("/"),
            );

            if listed.contains(&relative) {
                continue;
            }

            if derived {
                tree.nav.push(Entry::Page {
                    label: None,
                    source: relative,
                });
            } else {
                tree.orphans.push(relative);
            }
        }

        let mut documents = std::collections::BTreeMap::new();
        for relative in tree.pages() {
            if documents.contains_key(relative) {
                continue;
            }
            let path = files::contained_path(&root, relative)?;
            if !path.try_exists()? {
                return Err(invalid(format!(
                    "nav page {relative} was not found in docs_dir. Export generated pages before importing."
                )));
            }
            documents.insert(relative.clone(), config::read(&path, usize::MAX)?);
        }
        if documents.is_empty() {
            return Err(invalid(
                "no Markdown pages selected. Check docs_dir, nav and generated pages",
            ));
        }
        if let Some(settings) = snippet_options {
            snippets::expand(source, &root, settings, &mut documents)?;
        }
        let mut conversion = emit(&tree, |relative| documents.get(relative).cloned())?;
        conversion.notes.extend(notes);
        let site_url = config::string(&parsed, "site_url")?;
        let mut urls = crate::source_urls::SourceUrls::from_site_url(site_url)?;
        let directories = match parsed.get("use_directory_urls") {
            Some(Value::Bool(enabled)) => *enabled,
            None => true,
            _ => return Err(invalid("use_directory_urls must be a boolean")),
        } && site_url != Some("");
        for source in documents.keys().chain(tree.orphans.iter()) {
            let parent = source.parent().unwrap_or(Utf8Path::new(""));
            let name = source.file_stem().unwrap();
            let name = if name == "README" { "index" } else { name };
            let stem = if parent.as_str().is_empty() {
                name.to_owned()
            } else {
                format!("{parent}/{name}")
            };
            let html = if name == "index" || !directories {
                format!("{stem}.html")
            } else {
                format!("{stem}/index.html")
            };
            let target = documents
                .contains_key(source)
                .then(|| crate::references::route(source));
            urls.add(&html, target.clone())?;
            if directories {
                let directory = html.strip_suffix("index.html").unwrap();
                urls.add(directory, target)?;
                urls.add_page(source, directory)?;
            } else {
                urls.add_page(source, &html)?;
            }
        }
        crate::references::rewrite(
            &tree,
            &documents,
            crate::references::AssetSource::Documents,
            Some(&urls),
            options,
            &mut conversion,
        )?;

        if derived {
            conversion.notes.push(
                "The configuration had no nonempty `nav:`, so the sidebar was derived from the folder in filename order."
                    .into(),
            );
        }

        Ok(conversion)
    }
}

inventory::submit! {
    &MkDocs as &'static dyn Converter
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse_entry(value: &Value) -> Result<Entry> {
        Ok(parse_entries(std::slice::from_ref(value), "nav", 0)?.remove(0))
    }

    fn value(yaml: &str) -> Value {
        serde_yaml_ng::from_str(yaml).unwrap()
    }

    #[test]
    fn reads_a_bare_path() {
        let entry = parse_entry(&value("index.md")).unwrap();
        assert_eq!(
            entry,
            Entry::Page {
                label: None,
                source: Utf8PathBuf::from("index.md")
            }
        );
    }

    #[test]
    fn reads_a_labelled_page() {
        let entry = parse_entry(&value("Home: index.md")).unwrap();
        assert_eq!(
            entry,
            Entry::Page {
                label: Some("Home".into()),
                source: Utf8PathBuf::from("index.md")
            }
        );
    }

    #[test]
    fn reads_a_group_and_keeps_its_nesting() {
        let entry = parse_entry(&value("Guides:\n  - a.md\n  - Deep:\n    - b.md")).unwrap();
        match entry {
            Entry::Group { label, items } => {
                assert_eq!(label, "Guides");
                assert_eq!(items.len(), 2);
                assert!(matches!(items[1], Entry::Group { .. }));
            }
            other => panic!("expected a group, got {other:?}"),
        }
    }

    #[test]
    fn treats_a_url_as_a_link_out_rather_than_a_page() {
        let entry = parse_entry(&value("Blog: https://example.com")).unwrap();
        assert!(matches!(entry, Entry::Foreign { .. }));
    }

    #[test]
    fn survives_the_python_tags_a_material_config_carries() {
        let raw = "site_name: \"Acme !!python/text\"\nmarkdown_extensions:\n  - pymdownx.emoji:\n      emoji_index: !!python/name:material.extensions.emoji.twemoji\nnav:\n  - index.md\n";
        let parsed: Value = serde_yaml_ng::from_str(raw).unwrap();
        assert_eq!(
            parsed.get("site_name").unwrap().as_str(),
            Some("Acme !!python/text")
        );
        assert!(parsed.get("nav").is_some());
    }
}
