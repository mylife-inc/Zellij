//! Local PyMdown snippets run before Markdown parsing, including inside fences.
//! References in the expanded text belong to the containing Markdown page.
use super::config::{invalid, local_path, read, string};
use camino::{Utf8Path, Utf8PathBuf};
use regex::Regex;
use serde_yaml_ng::Value;
use std::{collections::BTreeMap, sync::LazyLock};
use zellij_core::{Result, files};

mod selection;

const MAX_BYTES: usize = 64 * 1024 * 1024;
const MAX_FILES: usize = 10_000;
const MAX_DEPTH: usize = 32;

enum BasePath {
    Fixed(Utf8PathBuf),
    PageDirectory,
}

fn base_paths(root: &Utf8Path, docs: &Utf8Path, settings: &Value) -> Result<Vec<BasePath>> {
    let entries = match settings.get("base_path") {
        Some(Value::Sequence(list)) => list.as_slice(),
        Some(value) => std::slice::from_ref(value),
        None => return Ok(vec![BasePath::Fixed(files::absolute_path(root)?)]),
    };
    let mut bases = Vec::new();
    for entry in entries {
        let error = || {
            invalid(
                "pymdownx.snippets base_path expects local paths or !relative, !relative $docs_dir or !relative $config_dir",
            )
        };
        let (base, name) = match entry {
            Value::String(s) if !s.trim().is_empty() => (root, s.as_str()),
            Value::Tagged(tag) if tag.tag == "relative" => {
                let value = match &tag.value {
                    Value::Null => "",
                    Value::String(s) => s.as_str(),
                    _ => return Err(error()),
                };
                let (prefix, suffix) = value.split_once('/').unwrap_or((value, "."));
                match prefix {
                    "$config_dir" => (root, suffix),
                    "$docs_dir" => (docs, suffix),
                    "" if value.is_empty() => {
                        bases.push(BasePath::PageDirectory);
                        continue;
                    }
                    _ => return Err(error()),
                }
            }
            _ => return Err(error()),
        };
        check_visible(name)?;
        let path = local_path(base, name)?;
        if path.try_exists()? {
            bases.push(BasePath::Fixed(path));
        }
    }
    Ok(bases)
}

fn auto_append(settings: &Value) -> Result<Vec<&str>> {
    let Some(value) = settings.get("auto_append") else {
        return Ok(Vec::new());
    };
    let error = || invalid("pymdownx.snippets auto_append requires a list of nonempty paths");
    let Value::Sequence(list) = value else {
        return Err(error());
    };
    list.iter()
        .map(|v| match v {
            Value::String(s) if !s.trim().is_empty() && !s.contains(['\r', '\n']) => Ok(s.as_str()),
            _ => Err(error()),
        })
        .collect()
}

fn check_visible(name: &str) -> Result<()> {
    if name
        .split('/')
        .any(|part| part != "." && part.starts_with('.'))
    {
        return Err(invalid(
            "snippet paths cannot use parent or hidden components",
        ));
    }
    Ok(())
}

pub(super) fn expand(
    root: &Utf8Path,
    docs: &Utf8Path,
    settings: &Value,
    documents: &mut BTreeMap<Utf8PathBuf, String>,
) -> Result<()> {
    let mut dedent = false;
    if let Value::Mapping(options) = settings {
        for (key, value) in options {
            match (key.as_str(), value) {
                (Some("base_path" | "auto_append" | "encoding"), _)
                | (Some("check_paths"), Value::Bool(_))
                | (Some("restrict_base_path"), Value::Bool(true))
                | (Some("url_download"), Value::Bool(false)) => (),
                (Some("dedent_subsections"), Value::Bool(enabled)) => dedent = *enabled,
                _ => {
                    return Err(invalid(format!(
                        "unsupported pymdownx.snippets setting {}. Use local UTF-8 files with restricted base paths and no downloads",
                        key.as_str().unwrap_or("(non-text key)")
                    )));
                }
            }
        }
    }
    if let Some(encoding) = string(settings, "encoding")?
        && !matches!(encoding.to_ascii_lowercase().as_str(), "utf-8" | "utf8")
    {
        return Err(invalid("pymdownx.snippets requires UTF-8"));
    }
    let append = auto_append(settings)?;
    let mut expander = Expander {
        bases: base_paths(root, docs, settings)?,
        page_dir: docs.to_owned(),
        stack: Vec::new(),
        dedent,
        remaining_reads: MAX_BYTES,
        remaining_selected: MAX_BYTES,
        remaining_expansion: MAX_BYTES,
        remaining_files: MAX_FILES,
    };
    for (path, source) in documents {
        let body = crate::frontmatter::parse(source, path)?.body;
        if append.is_empty() && !body.contains("8<-") {
            continue;
        }
        // Nested directives keep the containing Markdown page as their
        // origin, even when the fragment came from a different directory.
        expander.page_dir = docs.join(path.parent().unwrap_or(Utf8Path::new("")));
        let prefix = &source[..source.len() - body.len()];
        let first = prefix.bytes().filter(|&b| b == b'\n').count() + 1;
        let mut output = prefix.to_owned();
        expander.lines(body.lines(), path, first, "", &mut output)?;
        for target in &append {
            output.push('\n');
            expander
                .include(target, "", &mut output)
                .map_err(|e| invalid(format!("{path}: auto_append: {e}")))?;
        }
        // An included horizontal rule or YAML example must never become new
        // page metadata when the shared emitter reads the expanded document.
        if prefix.trim_start_matches('\u{feff}').is_empty()
            && output.trim_start_matches('\u{feff}').lines().next() == Some("---")
        {
            output.insert(prefix.len(), '\n');
        }
        *source = output;
    }
    Ok(())
}

struct Expander {
    bases: Vec<BasePath>,
    page_dir: Utf8PathBuf,
    stack: Vec<Utf8PathBuf>,
    dedent: bool,
    remaining_reads: usize,
    remaining_selected: usize,
    remaining_expansion: usize,
    remaining_files: usize,
}

static MARKER: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"^([ \t]*)(;*)-+8<-+(?:[ \t]+(?:"([^"]+)"|'([^']+)'))?[ \t]*$"#).unwrap()
});

impl Expander {
    fn resolve(&self, name: &str) -> Result<Utf8PathBuf> {
        let name = name.strip_prefix("./").unwrap_or(name);
        check_visible(name)?;
        let relative = Utf8Path::new(name);
        files::relative_path(relative)?;
        for base in &self.bases {
            let base = match base {
                BasePath::Fixed(path) => path,
                BasePath::PageDirectory => &self.page_dir,
            };
            if base.is_dir() {
                let candidate = files::contained_path(base, relative)?;
                if candidate.try_exists()? {
                    return Ok(candidate);
                }
            } else if base.file_name() == Some(name) {
                return Ok(base.clone());
            }
        }
        Err(invalid(format!(
            "snippet {name} not found in configured base paths"
        )))
    }

    fn include(&mut self, target: &str, indent: &str, out: &mut String) -> Result<()> {
        if self.stack.len() >= MAX_DEPTH || self.remaining_files == 0 {
            return Err(invalid(
                "snippet limit exceeded (32 levels or 10,000 inclusions)",
            ));
        }
        self.remaining_files -= 1;
        if target.contains("://") || target.starts_with("//") {
            return Err(invalid(
                "remote snippets are unsupported. Supply a local file",
            ));
        }
        if target.contains('\\') {
            return Err(invalid("use a relative snippet path with forward slashes"));
        }
        let (name, selector) = target
            .split_once(':')
            .map_or((target, None), |(name, sel)| (name, Some(sel)));
        let path = self.resolve(name.trim())?;
        if self.stack.contains(&path) {
            return Err(invalid(format!("snippet cycle at {name}")));
        }
        let content = read(&path, self.remaining_reads)?;
        self.remaining_reads -= content.len();
        let content = content.strip_prefix('\u{feff}').unwrap_or(&content);
        let selected =
            selection::select(content, selector, self.dedent, &mut self.remaining_selected)
                .map_err(|e| invalid(format!("{name}: {e}")))?;
        self.stack.push(path);
        self.lines(selected.into_iter(), Utf8Path::new(name), 1, indent, out)?;
        self.stack.pop();
        Ok(())
    }

    fn emit(&mut self, indent: &str, line: &str, out: &mut String) -> Result<()> {
        if !self.stack.is_empty() {
            self.remaining_expansion = self
                .remaining_expansion
                .checked_sub(indent.len() + line.len() + 1)
                .ok_or_else(|| invalid("expanded snippets exceed 64 MiB"))?;
        }
        out.push_str(indent);
        out.push_str(line);
        out.push('\n');
        Ok(())
    }

    fn lines<'a>(
        &mut self,
        lines: impl Iterator<Item = &'a str>,
        file: &Utf8Path,
        first: usize,
        indent: &str,
        out: &mut String,
    ) -> Result<()> {
        let mut block = None;
        for (offset, line) in lines.enumerate() {
            let number = first + offset;
            let (space, target) = if let Some(marker) = MARKER.captures(line) {
                if !marker[2].is_empty() {
                    self.emit(indent, &line.replacen(';', "", 1), out)?;
                    continue;
                }
                let Some(target) = marker.get(3).or_else(|| marker.get(4)) else {
                    block = if block.is_some() { None } else { Some(number) };
                    continue;
                };
                if block.is_some() {
                    return Err(invalid(format!(
                        "{file}:{number}: use unquoted file paths inside snippet blocks"
                    )));
                }
                (marker.get(1).unwrap().as_str(), target.as_str().trim())
            } else if block.is_some() {
                let target = line.trim();
                if target.is_empty() {
                    self.emit(indent, "", out)?;
                    continue;
                }
                (
                    &line[..line.len() - line.trim_start_matches([' ', '\t']).len()],
                    target,
                )
            } else {
                match selection::marker(line) {
                    Some((_, _, Some(at))) => {
                        let mut literal = line.to_owned();
                        literal.remove(at);
                        self.emit(indent, &literal, out)?;
                    }
                    Some(_) => (),
                    None => self.emit(indent, line, out)?,
                }
                continue;
            };
            if target.starts_with(';') {
                continue;
            }
            let width = space.bytes().fold(indent.len(), |width, c| {
                width + if c == b'\t' { 4 - width % 4 } else { 1 }
            });
            if width > 64 * 1024 {
                return Err(invalid(format!(
                    "{file}:{number}: snippet indentation exceeds 64 KiB"
                )));
            }
            let prefix = " ".repeat(width);
            self.include(target, &prefix, out)
                .map_err(|e| invalid(format!("{file}:{number}: {e}")))?;
        }
        if let Some(number) = block {
            return Err(invalid(format!(
                "{file}:{number}: unterminated snippet block"
            )));
        }
        Ok(())
    }
}
