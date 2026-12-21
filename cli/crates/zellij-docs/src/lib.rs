//! Native, offline Markdown publication. No container, Node, fetch-based router
//! or build-time CDN is involved. Hosted YAML/MDX sites remain the engine's job.
use camino::{Utf8Path, Utf8PathBuf};
use pulldown_cmark::{Event, Tag};
use serde_json::json;
use std::{collections::BTreeMap, fs};
use zellij_core::{Error, Result, files, output::StaticOutput, site::SiteInput};

mod terms;
pub use terms::{Term, TermCollection, TermOccurrence};
mod bibliography;
pub use bibliography::{Bibliography, Reference};
mod book;
pub use book::{Publication, ReadingEntry};
mod config;
mod diagnostics;
use diagnostics::Diagnostics;
pub use diagnostics::{CheckReport, Code, Diagnostic, Severity};
mod equations;
mod statements;
pub use equations::Equation;
pub use statements::{Statement, StatementKind};
pub mod fonts;
mod hosted;
mod links;
mod markdown;
mod math;
mod mermaid;
mod mindmap;
mod page;
pub mod pdf;
mod print_language;
mod sections;
pub mod server;
pub mod watch;
include!(concat!(env!("OUT_DIR"), "/fonts.rs"));

#[derive(Default, Clone, Copy)]
pub struct BuildOptions<'a> {
    pub fonts: Option<&'a fonts::Assets>,
    pub name: Option<&'a str>,
    pub theme: Option<&'a str>,
    pub features: Option<zellij_core::features::Features>,
}

/// Validate portable presentation settings without scanning or building content.
pub fn validate_settings(value: serde_yaml_ng::Value) -> Result<()> {
    config::Config::load(value).map(|_| ())
}

pub fn has_config(root: &Utf8Path) -> bool {
    config::present(root)
}

fn validate_theme(theme: &str) -> Result<()> {
    if !zellij_core::schema::themes()
        .iter()
        .any(|t| t.name == theme)
    {
        return Err(Error::InvalidArgument(format!(
            "unknown theme {theme:?}; run zel list themes"
        )));
    }
    Ok(())
}
pub struct BuildReport {
    pub pages: usize,
    pub warnings: Vec<String>,
}

/// A complete export that has not replaced the previous site yet.
/// Preview can hold its publication lock for only the final directory swap.
pub struct PreparedBuild {
    stage: StaticOutput,
    report: BuildReport,
}
impl PreparedBuild {
    pub fn publish(self) -> Result<BuildReport> {
        self.stage.publish()?;
        Ok(self.report)
    }
}
struct Page {
    source: Utf8PathBuf,
    output: Utf8PathBuf,
    markdown: markdown::Markdown,
    original: String,
}

// Filesystem paths become URL paths at this boundary. On Unix a backslash is
// an authored filename character and remains invalid, not a separator.
fn url_path(path: &Utf8Path) -> Utf8PathBuf {
    #[cfg(windows)]
    return path.as_str().replace('\\', "/").into();
    #[cfg(not(windows))]
    path.to_owned()
}

fn portable_path(path: &Utf8Path) -> Result<()> {
    files::relative_path(path)?;
    for part in path.as_str().split('/') {
        let stem = part.split('.').next().unwrap().to_ascii_uppercase();
        let reserved = [
            "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7",
            "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
            "COM¹", "COM²", "COM³", "LPT¹", "LPT²", "LPT³",
        ];
        if part.ends_with(['.', ' '])
            || part
                .chars()
                .any(|c| c.is_control() || "<>\"|?*".contains(c))
            || reserved.contains(&stem.as_str())
        {
            return Err(files::unsafe_path(
                path,
                "name cannot be represented portably on Windows",
            ));
        }
    }
    Ok(())
}

fn ignored_name(name: &str) -> bool {
    name.starts_with('.') || name == "node_modules"
}

fn discover(root: &Utf8Path) -> Result<Vec<Utf8PathBuf>> {
    let mut found = Vec::new();
    for entry in walkdir::WalkDir::new(root)
        .follow_links(false)
        .sort_by_file_name()
        .into_iter()
        .filter_entry(|e| e.depth() == 0 || !ignored_name(&e.file_name().to_string_lossy()))
    {
        let entry = entry.map_err(|e| files::unsafe_path(root, e.to_string()))?;
        let path = Utf8Path::from_path(entry.path())
            .ok_or_else(|| files::unsafe_path(root, "non-UTF-8 filename"))?;
        if entry.file_type().is_symlink() {
            return Err(files::unsafe_path(
                path,
                "symbolic links are not allowed inside documentation",
            ));
        }
        if !entry.file_type().is_file() {
            continue;
        }
        if path
            .extension()
            .is_some_and(|e| e.eq_ignore_ascii_case("mdx"))
        {
            return Err(files::unsafe_path(
                path,
                "portable builds accept Markdown, not MDX; use the hosted static target for MDX",
            ));
        }
        if path
            .extension()
            .is_some_and(|e| e.eq_ignore_ascii_case("md") || e.eq_ignore_ascii_case("markdown"))
        {
            let canonical = path.canonicalize_utf8()?;
            let relative = url_path(
                canonical
                    .strip_prefix(root)
                    .map_err(|_| files::unsafe_path(path, "document escapes source"))?,
            );
            portable_path(&relative)?;
            if relative
                .components()
                .next()
                .is_some_and(|p| p.as_str().eq_ignore_ascii_case("_zellij"))
            {
                return Err(files::unsafe_path(
                    path,
                    "_zellij is reserved for generated assets",
                ));
            }
            found.push(relative);
        }
    }
    if found.is_empty() {
        return Err(files::unsafe_path(
            root,
            "no .md or .markdown documents found",
        ));
    }
    Ok(found)
}

pub fn default_output(source: impl Into<SiteInput>) -> Result<Utf8PathBuf> {
    let site = zellij_core::site::Site::load(source)?;
    site.require(zellij_core::site::Renderer::Portable)?;
    if site.configured {
        Ok(site.output)
    } else {
        let name = site
            .root
            .file_name()
            .ok_or_else(|| files::unsafe_path(&site.root, "specify --out for a filesystem root"))?;
        Ok(site.root.with_file_name(format!("{name}-site")))
    }
}

pub fn build(
    source: impl Into<SiteInput>,
    output: &Utf8Path,
    options: BuildOptions<'_>,
) -> Result<BuildReport> {
    prepare(source, output, options)?.publish()
}

/// Validate and render in memory. No output directory or temporary files are created.
/// This checks content, not destination permissions, ownership, or available disk space.
pub fn check(source: impl Into<SiteInput>, strict: bool) -> CheckReport {
    let source = source.into();
    let mut diagnostics = Diagnostics::new(source.root());
    let compiled = compile(
        &source,
        BuildOptions::default(),
        &mut diagnostics,
        None,
        false,
        None,
        false,
    );
    let pages = compiled.as_ref().ok().map(|site| site.pages);
    let book = compiled.as_ref().ok().and_then(|site| site.book.clone());
    let exit_code = match compiled {
        Ok(_) if strict && !diagnostics.items.is_empty() => 3,
        Ok(_) => 0,
        Err(Error::Io(_)) => 1,
        Err(_) => 3,
    };
    CheckReport {
        schema_version: 1,
        target: "portable",
        root: diagnostics.root.to_string(),
        strict,
        ok: exit_code == 0,
        pages,
        book,
        diagnostics: diagnostics.items,
        exit_code,
    }
}

struct CompiledSite {
    book: Option<Publication>,
    root: Utf8PathBuf,
    files: BTreeMap<Utf8PathBuf, Vec<u8>>,
    pages: usize,
    features: Vec<&'static str>,
    pdf: Option<pdf::Source>,
}

pub fn prepare(
    source: impl Into<SiteInput>,
    output: &Utf8Path,
    options: BuildOptions<'_>,
) -> Result<PreparedBuild> {
    prepare_layout(source, output, options, None)
}

pub(crate) fn prepare_layout(
    source: impl Into<SiteInput>,
    output: &Utf8Path,
    options: BuildOptions<'_>,
    configured: Option<bool>,
) -> Result<PreparedBuild> {
    let source = source.into();
    let mut diagnostics = Diagnostics::new(source.root());
    let compiled = compile(
        &source,
        options,
        &mut diagnostics,
        configured,
        false,
        None,
        true,
    )?;
    let stage = StaticOutput::prepare(&compiled.root, output)?;
    let writes: Vec<_> = compiled
        .files
        .iter()
        .map(|(path, body)| (path.as_path(), body.as_slice()))
        .collect();
    files::write_files(&stage.directory, &writes, false)?;
    Ok(PreparedBuild {
        stage,
        report: BuildReport {
            pages: compiled.pages,
            warnings: diagnostics.warnings(),
        },
    })
}

fn compile(
    source: &SiteInput,
    options: BuildOptions<'_>,
    diagnostics: &mut Diagnostics,
    configured: Option<bool>,
    hosted: bool,
    print_layout: Option<pdf::Output>,
    require_fonts: bool,
) -> Result<CompiledSite> {
    let print = print_layout.is_some();
    let selected = diagnostics.capture(
        source.root().canonicalize_utf8().map_err(Error::from),
        Code::Source,
        None,
    )?;
    diagnostics.root = selected.clone();
    let selected_config = source.config_path();
    let config_name = Utf8Path::new(selected_config.file_name().unwrap_or(config::FILE));
    let site = diagnostics.capture(
        zellij_core::site::Site::load(source),
        Code::Configuration,
        Some(config_name),
    )?;
    if configured.is_some_and(|expected| expected != site.configured) {
        return diagnostics.capture(
            Err(Error::InvalidArgument(format!(
                "site layout changed; restore {} or restart preview",
                site.config_path
            ))),
            Code::Configuration,
            Some(config_name),
        );
    }
    diagnostics.capture(
        site.require(zellij_core::site::Renderer::Portable),
        Code::Configuration,
        Some(config_name),
    )?;
    // Flat sources retain their original meaning even if hosted markers exist;
    // configured sources always compile content/, never their generated output.
    let root = if site.configured {
        site.content
    } else {
        selected.clone()
    };
    diagnostics.root = root.clone();
    let relative_config = if site.configured {
        Utf8Path::new("..").join(config_name)
    } else {
        config_name.to_owned()
    };
    let config_file = relative_config.as_path();
    let mut config = diagnostics.capture(
        config::Config::load(site.portable),
        Code::Configuration,
        Some(config_file),
    )?;
    if require_fonts && let Some(book) = &config.book {
        fonts::require(&book.typography, &site.pdf, print, options.fonts)?;
    }
    if let Some(features) = options.features {
        config.markdown.math = features.maths;
        config.markdown.mermaid = features.diagrams;
    }
    let name = options
        .name
        .or(config.name.as_deref())
        .or(config.book.as_ref().map(|book| book.title.as_str()))
        .unwrap_or_else(|| selected.file_name().unwrap_or("Documentation"));
    let theme = options
        .theme
        .or(config.theme.as_deref())
        .unwrap_or(if config.book.is_some() {
            "paper"
        } else {
            "cupertino"
        });
    diagnostics.capture(
        validate_theme(theme),
        Code::Configuration,
        Some(config_file),
    )?;
    if name.trim().is_empty() {
        return diagnostics.capture(
            Err(Error::InvalidArgument("site name must not be empty".into())),
            Code::Configuration,
            Some(config_file),
        );
    }
    let sources = diagnostics.capture(discover(&root), Code::Source, None)?;
    let mut pages = Vec::new();
    let mut first_error = None;
    for source in &sources {
        let mut original = String::new();
        let stem = source.file_stem().unwrap();
        let directory = source.parent().unwrap();
        let index = stem.eq_ignore_ascii_case("index")
            || (stem.eq_ignore_ascii_case("readme")
                && !sources.iter().any(|p| {
                    p.parent() == Some(directory)
                        && p.file_stem()
                            .is_some_and(|s| s.eq_ignore_ascii_case("index"))
                }));
        let output = if index {
            url_path(&directory.join("index.html"))
        } else {
            source.with_extension("html")
        };
        let fallback = if stem.eq_ignore_ascii_case("index") || stem.eq_ignore_ascii_case("readme")
        {
            directory.file_name().unwrap_or(name)
        } else {
            stem
        };
        let parsed = diagnostics
            .capture(
                fs::read_to_string(root.join(source)).map_err(Error::from),
                Code::Source,
                Some(source),
            )
            .and_then(|text| {
                if config.book.is_some() {
                    original = text.clone();
                }
                diagnostics.capture(
                    markdown::parse_book(
                        &text,
                        fallback,
                        config.markdown.math,
                        config.markdown.mermaid,
                        config.book.is_some(),
                    )
                    .map_err(|e| files::unsafe_path(source, e.to_string())),
                    Code::Markdown,
                    Some(source),
                )
            });
        let markdown = match parsed {
            Ok(markdown) => markdown,
            Err(error) => {
                first_error.get_or_insert(error);
                continue;
            }
        };
        if markdown.literal_html {
            diagnostics.raw_html(source);
        }
        pages.push(Page {
            source: source.clone(),
            output,
            markdown,
            original,
        });
    }
    if let Some(error) = first_error.take() {
        return Err(error);
    }
    if !pages.iter().any(|p| p.output == "index.html") {
        pages.push(Page {
            source: "".into(),
            original: String::new(),
            output: "index.html".into(),
            markdown: diagnostics.capture(
                markdown::parse(
                    "",
                    config
                        .book
                        .as_ref()
                        .map_or(name, |book| book.title.as_str()),
                    false,
                    false,
                ),
                Code::Rendering,
                None,
            )?,
        });
    }
    pages.sort_by(|a, b| {
        (a.output != "index.html", a.markdown.order, &a.output).cmp(&(
            b.output != "index.html",
            b.markdown.order,
            &b.output,
        ))
    });
    let bibliography = diagnostics.capture(
        bibliography::prepare(config.book.as_ref(), &root, &mut pages),
        Code::Configuration,
        Some(config_file),
    )?;
    let terms = diagnostics.capture(
        terms::prepare(config.book.as_ref(), &root, &mut pages),
        Code::Configuration,
        Some(config_file),
    )?;
    let (navigation, mut publication) = diagnostics.capture(
        if let Some(manifest) = &config.book {
            book::resolve(manifest, &pages).map(|(nav, book)| (nav, Some(book)))
        } else {
            config::Navigation::resolve(&config, &pages).map(|nav| (nav, None))
        },
        Code::Configuration,
        Some(config_file),
    )?;
    if let Some(book) = &mut publication {
        book.bibliography = bibliography;
        book.terms = terms;
        diagnostics.capture(terms::resolve(book, &pages), Code::Reference, None)?;
        diagnostics.capture(bibliography::resolve(book, &pages), Code::Reference, None)?;
        diagnostics.capture(equations::resolve(book, &pages), Code::Reference, None)?;
        diagnostics.capture(statements::resolve(book, &pages), Code::Reference, None)?;
        diagnostics.capture(
            equations::validate_references(book, &pages),
            Code::Reference,
            None,
        )?;
    }
    let mut resolver = links::Resolver {
        root: &root,
        pages: &pages,
        book: publication.as_ref(),
        assets: BTreeMap::new(),
    };
    for (path, bytes) in
        diagnostics.capture(config.logos(&root), Code::Configuration, Some(config_file))?
    {
        resolver.assets.insert(path, bytes);
    }
    if let Some(manifest) = &config.book
        && let Some((path, bytes)) = diagnostics.capture(
            book::cover(manifest, &root),
            Code::Configuration,
            Some(config_file),
        )?
    {
        resolver.assets.insert(path, bytes);
    }
    let mut rewritten = Vec::new();
    for page in &pages {
        let mut events = page.markdown.events.clone();
        for event in &mut events {
            let (url, image) = match event {
                Event::Start(Tag::Link { dest_url, .. }) => (dest_url, false),
                Event::Start(Tag::Image { dest_url, .. }) => (dest_url, true),
                _ => continue,
            };
            if publication.is_some()
                && (url.starts_with(bibliography::SCHEME) || terms::target(url).is_some())
            {
                continue;
            }
            match diagnostics.capture(
                resolver.rewrite(page, url, image),
                Code::Reference,
                Some(&page.source),
            ) {
                Ok(value) => *url = value.into(),
                Err(error) => {
                    first_error.get_or_insert(error);
                }
            }
        }
        if let Some(book) = &publication {
            events = equations::references(events, book, page, &pages)?;
            events = bibliography::references(events, book, page)?;
            events = terms::references(events, book, page);
        }
        rewritten.push(events);
    }
    if let Some(error) = first_error {
        return Err(error);
    }
    let assets = resolver.assets;
    if let Some(book) = &publication {
        for (page, events) in pages.iter_mut().zip(&rewritten) {
            page.markdown.text =
                if page.output == bibliography::OUTPUT && book.bibliography.is_some() {
                    bibliography::search(book)
                } else if let Some(collection) = terms::collection_for_page(book, page) {
                    terms::search(collection)
                } else {
                    statements::text(events, book)?
                };
        }
    }
    if let Some(book) = &mut publication {
        diagnostics.capture(
            book.finish(&pages, &assets),
            Code::Rendering,
            Some(config_file),
        )?;
    }
    let presentation = page::Presentation {
        pdf: print,
        name,
        theme,
        logo: config.brand.as_ref().and_then(|b| b.logo.as_ref()),
        company: config.brand.as_ref().and_then(|b| b.company.as_ref()),
        book: publication.as_ref(),
    };
    let pdf = if let Some(layout) = print_layout {
        Some(pdf::compose(
            publication.as_ref().ok_or_else(|| {
                Error::InvalidArgument("PDF export requires a portable book manifest".into())
            })?,
            &pages,
            &rewritten,
            &assets,
            &site.pdf,
            options.fonts,
            layout,
        )?)
    } else {
        None
    };
    let mut hosted_files = if hosted {
        Some(hosted::emit(
            &config,
            &presentation,
            &pages,
            &navigation,
            &rewritten,
            &assets,
        )?)
    } else {
        None
    };
    let mut files = BTreeMap::<Utf8PathBuf, Vec<u8>>::new();
    if publication
        .as_ref()
        .and_then(|book| book.bibliography.as_ref())
        .is_some_and(|bibliography| bibliography.source.ends_with(".bib"))
    {
        let notices = include_bytes!("../assets/bibtex-notices.txt").to_vec();
        files.insert("_zellij/bibtex-notices.txt".into(), notices.clone());
        if let Some(hosted) = &mut hosted_files {
            hosted.insert("assets/bibtex-notices.txt".into(), notices);
        }
    }
    if publication
        .as_ref()
        .and_then(|b| b.bibliography.as_ref())
        .is_some_and(|b| b.csl.is_some())
    {
        for (name, bytes) in [
            (
                "csl-notices.txt",
                include_bytes!("../assets/csl-notices.txt").as_slice(),
            ),
            (
                "csl-locales-en-US.xml",
                include_bytes!("../assets/csl-locales-en-US.xml").as_slice(),
            ),
            (
                "csl-provenance.json",
                include_bytes!("../assets/csl-provenance.json").as_slice(),
            ),
        ] {
            files.insert(format!("_zellij/{name}").into(), bytes.to_vec());
            if let Some(hosted) = &mut hosted_files {
                hosted.insert(format!("assets/{name}").into(), bytes.to_vec());
            }
        }
    }
    for ((index, page), events) in pages.iter().enumerate().zip(rewritten) {
        let mut body = String::new();
        let highlighted = diagnostics.capture(
            markdown::highlight(events, config.markdown.mermaid, publication.as_ref(), page),
            Code::Rendering,
            Some(&page.source),
        )?;
        pulldown_cmark::html::push_html(&mut body, highlighted.into_iter());
        if page.source.as_str().is_empty() {
            body = page::contents(page, &pages, &navigation);
            if let Some(book) = &publication {
                body = format!(
                    "{}<h2>Contents</h2><ul class=\"document-list\">{}</ul>",
                    book.introduction(),
                    navigation.render_items(&navigation.items[1..], page, &pages)
                );
            }
        }
        if let Some(book) = &publication
            && book.entry(index).kind == "bibliography"
        {
            body = bibliography::html(book);
        }
        if let Some(collection) = publication
            .as_ref()
            .and_then(|b| terms::collection_for_page(b, page))
        {
            body = terms::html(collection);
        }
        let html = page::render(&presentation, page, index, &pages, &navigation, &body);
        if files
            .insert(page.output.clone(), html.into_bytes())
            .is_some()
        {
            return diagnostics.capture(
                Err(files::unsafe_path(
                    &page.output,
                    "documents have the same HTML output path",
                )),
                Code::OutputPath,
                Some(&page.source),
            );
        }
    }
    for (path, bytes) in assets {
        if files.insert(path.clone(), bytes).is_some() {
            return diagnostics.capture(
                Err(files::unsafe_path(
                    &path,
                    "asset collides with a generated page",
                )),
                Code::OutputPath,
                Some(&path),
            );
        }
    }
    for (path, bytes) in FONTS {
        files.insert(
            Utf8PathBuf::from(format!("_zellij/fonts/{path}")),
            bytes.to_vec(),
        );
    }
    if pages
        .iter()
        .any(|p| p.markdown.has_math || p.markdown.has_mermaid)
    {
        for (name, bytes) in math::ASSETS {
            files.insert(format!("_zellij/math/{name}").into(), bytes.to_vec());
        }
    }
    if pages.iter().any(|p| p.markdown.has_mermaid) {
        for (name, bytes) in mermaid::ASSETS {
            files.insert(format!("_zellij/mermaid/{name}").into(), bytes.to_vec());
        }
    }
    if pages.iter().any(|p| p.markdown.has_mindmap) {
        files.insert(
            "_zellij/mindmap.css".into(),
            include_bytes!("../assets/mindmap.css").to_vec(),
        );
    }
    files.insert(
        "_zellij/themes.css".into(),
        include_bytes!("../assets/themes.css").to_vec(),
    );
    files.insert(
        "_zellij/style.css".into(),
        include_bytes!("../assets/style.css").to_vec(),
    );
    files.insert(
        "_zellij/site.js".into(),
        include_bytes!("../assets/site.js").to_vec(),
    );
    let search: Vec<_> = pages.iter().map(|p| json!({
        "path": p.output.as_str(), "title": p.markdown.title, "text": p.markdown.text,
        "headings": p.markdown.headings.iter().map(|h| json!({"id": h.id, "title": h.title})).collect::<Vec<_>>()
    })).collect();
    let data = diagnostics
        .capture(
            serde_json::to_string(&search).map_err(|e| Error::Io(std::io::Error::other(e))),
            Code::Rendering,
            None,
        )?
        .replace('<', "\\u003c")
        .replace('\u{2028}', "\\u2028")
        .replace('\u{2029}', "\\u2029");
    files.insert(
        "_zellij/search.js".into(),
        format!("window.ZELLIJ_SEARCH={data};\n").into_bytes(),
    );
    if let Some(book) = &publication {
        files.extend(fonts::web_files(
            &book.manifest.typography,
            options.fonts,
            "_zellij/book-fonts",
        )?);
        if let Some(hosted) = &mut hosted_files {
            hosted.extend(fonts::web_files(
                &book.manifest.typography,
                options.fonts,
                "assets/book-fonts",
            )?);
        }
        if book
            .manifest
            .language
            .split('-')
            .next()
            .is_some_and(|s| s.eq_ignore_ascii_case("ar"))
        {
            files.insert(
                "_zellij/book-language.css".into(),
                include_bytes!("../../../../engine/packages/zellij/src/styles/book-language.css")
                    .to_vec(),
            );
        }
        if !book.manifest.edition.is_classic() {
            files.insert(
                "_zellij/book-editions.css".into(),
                include_bytes!("../../../../engine/packages/zellij/src/styles/book-editions.css")
                    .to_vec(),
            );
        }
        files.insert(
            "_zellij/book.json".into(),
            serde_json::to_vec_pretty(book).map_err(|e| Error::Io(std::io::Error::other(e)))?,
        );
    }
    // Check case-only ancestor conflicts too: A/x and a/y collide on Windows
    // even though their complete paths differ. Every failure precedes publish.
    let mut names = BTreeMap::new();
    for path in files.keys() {
        diagnostics.capture(portable_path(path), Code::OutputPath, None)?;
        for ancestor in path.ancestors().skip(1) {
            if files.contains_key(ancestor) {
                return diagnostics.capture(
                    Err(files::unsafe_path(
                        path,
                        "file/directory output path collision",
                    )),
                    Code::OutputPath,
                    None,
                );
            }
        }
        for component in path.ancestors().filter(|p| !p.as_str().is_empty()) {
            if let Some(previous) = names.insert(component.as_str().to_lowercase(), component)
                && previous != component
            {
                return diagnostics.capture(
                    Err(files::unsafe_path(path, "case-only output path collision")),
                    Code::OutputPath,
                    None,
                );
            }
        }
    }
    Ok(CompiledSite {
        pdf,
        book: publication,
        root,
        files: hosted_files.unwrap_or(files),
        pages: pages.len(),
        features: [
            ("maths", pages.iter().any(|p| p.markdown.has_math)),
            ("diagrams", pages.iter().any(|p| p.markdown.has_mermaid)),
        ]
        .into_iter()
        .filter_map(|(name, used)| used.then_some(name))
        .collect(),
    })
}

pub struct HostedReport {
    pub pages: usize,
    pub warnings: Vec<String>,
    /// Optional hosted features actually required by the parsed documents.
    pub features: Vec<&'static str>,
}

/// Adapt validated portable Markdown to the hosted engine's inert document
/// format. Callers own the new/empty destination; authored content is never edited.
pub fn adapt_hosted(source: impl Into<SiteInput>, output: &Utf8Path) -> Result<HostedReport> {
    adapt_hosted_with_options(source, output, BuildOptions::default())
}

/// Adapt with invocation-only presentation overrides, leaving source files intact.
pub fn adapt_hosted_with_options(
    source: impl Into<SiteInput>,
    output: &Utf8Path,
    options: BuildOptions<'_>,
) -> Result<HostedReport> {
    let source = source.into();
    let mut diagnostics = Diagnostics::new(source.root());
    let compiled = compile(&source, options, &mut diagnostics, None, true, None, true)?;
    files::disjoint(&compiled.root, output)?;
    files::empty_directory(output)?;
    let writes: Vec<_> = compiled
        .files
        .iter()
        .map(|(p, b)| (p.as_path(), b.as_slice()))
        .collect();
    files::write_files(output, &writes, false)?;
    Ok(HostedReport {
        pages: compiled.pages,
        warnings: diagnostics.warnings(),
        features: compiled.features,
    })
}
