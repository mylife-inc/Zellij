//! Resolve references against the complete import, before writing any files.
//! Markdown offsets keep code examples and link labels out of the rewrite.

use crate::{
    AssetPolicy, Conversion, ConvertOptions, LinkedAsset, OutputAsset, Unmapped, emit::slug_for,
    model::DocTree,
};
use camino::{Utf8Path, Utf8PathBuf};
use pulldown_cmark::{Event, LinkType, Options, Parser, Tag, TagEnd};
use regex::Regex;
use std::{
    collections::{BTreeMap, BTreeSet},
    ops::Range,
    sync::LazyLock,
};
use unicode_normalization::UnicodeNormalization;
use zellij_core::{
    Result,
    files::{contained_path, unsafe_path},
};

// Keep these rules aligned with content/naming.ts and guide-folder.ts. The CI
// fixture compares converted links to routes loaded by the actual engine.
pub(crate) fn route(source: &Utf8PathBuf) -> String {
    static PREFIX: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^[0-9]+\s*[-._]\s*(\S.*)$").unwrap());
    static ACRONYM: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"([A-Z]+)([A-Z][a-z])").unwrap());
    static CAMEL: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"([a-z0-9])([A-Z])").unwrap());
    static SEPARATORS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[^a-z0-9]+").unwrap());
    let slug = slug_for(source);
    let parts: Vec<_> = slug.split('/').collect();
    let count = parts.len() - usize::from(parts.last() == Some(&"index"));
    let mut out = String::from("/guide");
    for part in &parts[..count] {
        let name = PREFIX.replace(part, "$1");
        let name = if name.contains(|c: char| c.is_whitespace() || "-_.".contains(c)) {
            name.into_owned()
        } else {
            CAMEL
                .replace_all(&ACRONYM.replace_all(&name, "$1 $2"), "$1 $2")
                .into_owned()
        };
        let folded: String = name
            .nfkd()
            .filter(|c| !(('\u{0300}'..='\u{036f}').contains(c)))
            .collect();
        let lower = folded.to_lowercase();
        let segment = SEPARATORS.replace_all(&lower, "-");
        let segment = segment.trim_matches('-');
        if !segment.is_empty() {
            out.push('/');
            out.push_str(segment);
        }
    }
    out
}

pub(crate) fn decode(value: &str) -> Option<String> {
    let mut bytes = Vec::new();
    let mut iter = value.bytes();
    while let Some(b) = iter.next() {
        if b == b'%' {
            let hi = (iter.next()? as char).to_digit(16)?;
            let lo = (iter.next()? as char).to_digit(16)?;
            bytes.push((hi * 16 + lo) as u8);
        } else {
            bytes.push(b);
        }
    }
    String::from_utf8(bytes).ok()
}

/// Match case-insensitive and canonically equivalent export filenames.
pub(crate) fn route_key(value: &str) -> String {
    value.nfc().collect::<String>().to_lowercase()
}

pub(crate) fn encode_path(value: &str) -> String {
    let mut out = String::new();
    for b in value.bytes() {
        if b.is_ascii_alphanumeric() || b"/-._~".contains(&b) {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

/// URL dot segments are legal within the source root. The resulting filesystem
/// path still goes through the shared portable-path and symlink checks.
fn resolve(parent: &Utf8Path, url: &str) -> Option<Utf8PathBuf> {
    let decoded = decode(url)?;
    if decoded.contains(['\\', ':', '\0']) || decoded.starts_with('/') {
        return None;
    }
    let mut parts: Vec<_> = parent
        .as_str()
        .split('/')
        .filter(|s| !s.is_empty())
        .collect();
    for part in decoded.split('/') {
        match part {
            "" | "." => {}
            ".." => {
                parts.pop()?;
            }
            other => parts.push(other),
        }
    }
    let path = Utf8PathBuf::from(parts.join("/"));
    if !path.as_str().is_empty() {
        zellij_core::files::relative_path(&path).ok()?;
    }
    Some(path)
}

fn external(url: &str) -> bool {
    url.starts_with("//")
        || url.split_once(':').is_some_and(|(scheme, _)| {
            scheme.starts_with(|c: char| c.is_ascii_alphabetic())
                && scheme
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || "+-.".contains(c))
        })
}

#[derive(Clone, Copy)]
pub(crate) enum AssetSource<'a> {
    Documents,
    Jekyll(&'a BTreeSet<Utf8PathBuf>),
    Sphinx(&'a BTreeSet<Utf8PathBuf>),
    Hugo(&'a crate::hugo::Assets),
    Docusaurus(&'a Utf8Path),
    VitePress,
}

struct Resolver<'a> {
    tree: &'a DocTree,
    asset_source: AssetSource<'a>,
    source_urls: Option<&'a crate::source_urls::SourceUrls>,
    options: &'a ConvertOptions,
    routes: BTreeMap<Utf8PathBuf, String>,
    assets: BTreeMap<Utf8PathBuf, Vec<u8>>,
    linked_assets: BTreeMap<String, Utf8PathBuf>,
    unmapped: Vec<Unmapped>,
    fragments: bool,
}

impl Resolver<'_> {
    fn absolute_asset(
        &self,
        relative: Utf8PathBuf,
    ) -> Result<(Utf8PathBuf, Utf8PathBuf, &'static str)> {
        let (root, namespace) = match self.asset_source {
            AssetSource::Documents | AssetSource::Jekyll(_) | AssetSource::Sphinx(_) => {
                (self.tree.root.clone(), "docs")
            }
            AssetSource::Hugo(assets) => {
                let content = assets.website.get(&relative);
                let static_file = contained_path(&assets.static_root, &relative)?.is_file();
                if content.is_some() && static_file {
                    return Err(unsafe_path(
                        &relative,
                        "Hugo resource and static file share a website URL; resolve the ambiguity before importing",
                    ));
                }
                if let Some(content) = content {
                    return Ok((self.tree.root.clone(), content.clone(), "docs"));
                }
                (assets.static_root.clone(), "static")
            }
            AssetSource::Docusaurus(project) => {
                (contained_path(project, Utf8Path::new("static"))?, "static")
            }
            AssetSource::VitePress => {
                let public = contained_path(&self.tree.root, Utf8Path::new("public"))?;
                if relative.as_str().is_empty() {
                    return Ok((public, relative, "public"));
                }
                let public_file = contained_path(&public, &relative)?.is_file();
                let source_file = contained_path(&self.tree.root, &relative)?.is_file();
                if public_file && source_file {
                    return Err(unsafe_path(
                        &relative,
                        "VitePress asset exists in both the source and public directories; resolve the ambiguity before importing",
                    ));
                }
                if public_file {
                    (public, "public")
                } else {
                    (self.tree.root.clone(), "docs")
                }
            }
        };
        Ok((root, relative, namespace))
    }

    fn report(&mut self, source: &Utf8Path, url: &str, reason: &str) {
        self.unmapped.push(Unmapped {
            source: source.to_owned(),
            reason: format!("reference {url:?}: {reason}; left unchanged"),
        });
    }

    fn href(&mut self, source: &Utf8Path, url: &str, image: bool) -> Result<String> {
        if url.is_empty() {
            return Ok(url.to_owned());
        }
        if url.starts_with(['#', '?']) {
            self.fragments |= url.contains('#');
            return Ok(url.to_owned());
        }
        let end = url.find(['?', '#']).unwrap_or(url.len());
        let (path, suffix) = url.split_at(end);
        let mut website_asset = None;
        if let Some(urls) = self.source_urls
            && let Some(website_path) = urls.path(path)?
        {
            if let Some(target) = urls.document(&website_path) {
                if !image && let Some(target) = target {
                    self.fragments |= url.contains('#');
                    return Ok(format!("{}{suffix}", encode_path(target)));
                }
                self.report(
                    source,
                    url,
                    if image {
                        "website URL identifies a document, not an image asset"
                    } else {
                        "source website URL is ambiguous or its document was not imported"
                    },
                );
                return Ok(url.to_owned());
            }
            website_asset = urls.asset(&website_path).map(Utf8PathBuf::from);
            if website_asset.is_none()
                && (matches!(
                    self.asset_source,
                    AssetSource::Documents | AssetSource::Jekyll(_) | AssetSource::Hugo(_)
                ) || !path.starts_with('/'))
            {
                self.report(source, url, "URL is outside the source deployment prefix");
                return Ok(url.to_owned());
            }
        }
        if website_asset.is_none() && external(url) {
            return Ok(url.to_owned());
        }
        self.fragments |= url.contains('#');
        // Docusaurus documents static-folder assets as /img/x and
        // @site/static/img/x. Neither authorizes arbitrary project-root reads.
        let static_path = match self.asset_source {
            AssetSource::Documents
            | AssetSource::Jekyll(_)
            | AssetSource::Hugo(_)
            | AssetSource::Sphinx(_) => None,
            AssetSource::Docusaurus(_) => path
                .strip_prefix("@site/static/")
                .or_else(|| path.strip_prefix('/')),
            AssetSource::VitePress => path.strip_prefix('/'),
        };
        let (root, relative, namespace) = if let Some(relative) = website_asset {
            self.absolute_asset(relative)?
        } else if let Some(path) = static_path {
            let Some(relative) = resolve(Utf8Path::new(""), path) else {
                return Err(unsafe_path(
                    Utf8Path::new(path),
                    "asset reference escapes its static root or is not portable",
                ));
            };
            self.absolute_asset(relative)?
        } else {
            if path.starts_with('/') {
                self.report(source, url, "root-relative source URLs cannot be mapped without the source deployment configuration");
                return Ok(url.to_owned());
            }
            let relative = resolve(source.parent().unwrap_or(Utf8Path::new("")), path);
            if !image && let Some(route) = relative.as_ref().and_then(|p| self.routes.get(p)) {
                return Ok(format!("{}{suffix}", encode_path(route)));
            }
            let mut routes = BTreeSet::new();
            if !image
                && let Some(relative) = &relative
                && relative.extension().is_none()
            {
                // A unique extensionless document or directory index is safe;
                // competing candidates are reported instead of guessed.
                let candidates = [
                    relative.with_extension("md"),
                    relative.with_extension("mdx"),
                    relative.with_extension("markdown"),
                    relative.join("index.md"),
                    relative.join("index.mdx"),
                    relative.join("index.markdown"),
                ];
                routes = candidates
                    .iter()
                    .filter_map(|p| self.routes.get(p))
                    .collect();
            }
            // Exact local files (including HTML downloads) retain their source
            // semantics. URL lookup is a fallback, never a new asset root.
            let local_file = relative
                .as_ref()
                .filter(|p| !p.as_str().is_empty())
                .map(|p| contained_path(&self.tree.root, p))
                .transpose()?
                .is_some_and(|p| p.is_file());
            let markdown_file = decode(path).is_some_and(|path| {
                Utf8Path::new(&path).extension().is_some_and(|extension| {
                    ["md", "mdx", "markdown"]
                        .iter()
                        .any(|known| extension.eq_ignore_ascii_case(known))
                })
            });
            if !local_file
                && !markdown_file
                && let Some(urls) = self.source_urls
                && let Some(target) = urls.relative_document(source, path)?
            {
                use crate::source_urls::DocumentMatch;
                match target {
                    DocumentMatch::Found(target) if !image => {
                        if routes.iter().any(|route| route.as_str() != target) {
                            self.report(source, url, "relative URL and extensionless file lookup select different documents; use an explicit Markdown file or root-relative website URL");
                            return Ok(url.to_owned());
                        }
                        return Ok(format!("{}{suffix}", encode_path(target)));
                    }
                    _ => {
                        self.report(source, url, if image {
                            "relative website URL identifies a document, not an image asset"
                        } else {
                            "relative source website URL is ambiguous, its document was not imported, or its destination depends on an unspecified trailingSlash setting"
                        });
                    }
                }
                return Ok(url.to_owned());
            }
            let Some(relative) = relative else {
                return Err(unsafe_path(
                    Utf8Path::new(path),
                    "reference escapes the documentation root or is not a portable UTF-8 path",
                ));
            };
            if routes.len() == 1 {
                return Ok(format!("{}{suffix}", encode_path(routes.first().unwrap())));
            }
            if routes.len() > 1 {
                self.report(source, url, "ambiguous document target");
                return Ok(url.to_owned());
            }
            (self.tree.root.clone(), relative, "docs")
        };
        if relative.as_str().is_empty() {
            self.report(
                source,
                url,
                "no converted index document or asset at this root",
            );
            return Ok(url.to_owned());
        }
        // Do not publish unlisted documents as downloadable assets.
        if relative.extension().is_some_and(|extension| {
            ["md", "mdx", "markdown"]
                .iter()
                .any(|known| extension.eq_ignore_ascii_case(known))
        }) {
            self.report(
                source,
                url,
                "document is missing or was not included in the converted navigation",
            );
            return Ok(url.to_owned());
        }
        let full = contained_path(&root, &relative)?;
        if let AssetSource::Hugo(assets) = self.asset_source {
            let eligible = if namespace == "static" {
                &assets.static_files
            } else {
                &assets.content
            };
            if !eligible.contains(&relative) {
                self.report(
                    source,
                    url,
                    "excluded, page-resource or unavailable Hugo asset; not copied",
                );
                return Ok(url.to_owned());
            }
        }
        if let AssetSource::Jekyll(eligible) = self.asset_source
            && !eligible.contains(&relative)
        {
            self.report(
                source,
                url,
                "excluded, template-only or unavailable Jekyll asset; not copied",
            );
            return Ok(url.to_owned());
        }
        if let AssetSource::Sphinx(eligible) = self.asset_source
            && !eligible.contains(&relative)
        {
            self.report(
                source,
                url,
                "excluded, source/configuration or unavailable Sphinx asset; not copied",
            );
            return Ok(url.to_owned());
        }
        if !full.is_file() {
            self.report(
                source,
                url,
                "no converted document or regular asset file at this path",
            );
            return Ok(url.to_owned());
        }
        match &self.options.assets {
            AssetPolicy::Skip => {
                self.report(source, url, "asset copying is disabled");
                return Ok(url.to_owned());
            }
            AssetPolicy::Link(base) => {
                let public = base.href(relative.as_str());
                if let Some(previous) = self.linked_assets.get(&public) {
                    if previous != &full {
                        return Err(unsafe_path(
                            &full,
                            format!(
                                "both {previous} and {full} map to the same public asset URL {public}; rename one asset or use --assets copy"
                            ),
                        ));
                    }
                } else {
                    self.linked_assets.insert(public.clone(), full);
                }
                return Ok(format!("{public}{suffix}"));
            }
            AssetPolicy::Copy => {}
        }
        let destination = Utf8PathBuf::from(format!("assets/imported/{namespace}/{relative}"));
        if !self.assets.contains_key(&destination) {
            self.assets
                .insert(destination.clone(), std::fs::read(&full)?);
        }
        let public = destination.as_str().strip_prefix("assets/").unwrap();
        Ok(format!("/_zellij/assets/{}{suffix}", encode_path(public)))
    }

    fn markdown(&mut self, source: &Utf8Path, body: &str) -> Result<String> {
        let parser = Parser::new_ext(
            body,
            Options::ENABLE_TABLES | Options::ENABLE_STRIKETHROUGH | Options::ENABLE_FOOTNOTES,
        );
        let definitions: Vec<_> = parser
            .reference_definitions()
            .iter()
            .map(|(_, def)| def.span.clone())
            .collect();
        let mut edits: Vec<(Range<usize>, String)> = Vec::new();
        // The parser gives a link's full span. Child spans locate the closing
        // label bracket without guessing at escaped brackets or inline code.
        struct Link {
            span: Range<usize>,
            label_end: usize,
            url: String,
            title: String,
            kind: LinkType,
            image: bool,
        }
        let mut stack: Vec<Link> = Vec::new();
        for (event, span) in parser.into_offset_iter() {
            let image = matches!(&event, Event::Start(Tag::Image { .. }));
            match event {
                Event::Start(Tag::Link {
                    link_type,
                    dest_url,
                    title,
                    ..
                })
                | Event::Start(Tag::Image {
                    link_type,
                    dest_url,
                    title,
                    ..
                }) => {
                    if let Some(parent) = stack.last_mut() {
                        parent.label_end = parent.label_end.max(span.end);
                    }
                    stack.push(Link {
                        label_end: span.start + if image { 2 } else { 1 },
                        span,
                        url: dest_url.to_string(),
                        title: title.to_string(),
                        kind: link_type,
                        image,
                    });
                }
                Event::End(TagEnd::Link | TagEnd::Image) => {
                    let link = stack.pop().expect("balanced Markdown links");
                    if matches!(link.kind, LinkType::Autolink | LinkType::Email) {
                        continue;
                    }
                    let url = self.href(source, &link.url, link.image)?;
                    // Expand reference uses to inline links; definitions can
                    // then be removed, including multiline/angle destinations
                    // which the MDX safety pass otherwise treats as markup.
                    if url == link.url && link.kind == LinkType::Inline {
                        continue;
                    }
                    let tail = &body[link.label_end..link.span.end];
                    let Some(close) = tail.find(']') else {
                        continue;
                    };
                    let title = if link.title.is_empty() {
                        String::new()
                    } else {
                        format!(
                            " \"{}\"",
                            link.title.replace('\\', "\\\\").replace('"', "\\\"")
                        )
                    };
                    edits.push((
                        link.label_end + close..link.span.end,
                        format!("](<{url}>{title})"),
                    ));
                }
                Event::Html(ref html) | Event::InlineHtml(ref html) => {
                    static ATTRIBUTE: LazyLock<Regex> =
                        LazyLock::new(|| Regex::new(r"(?i)\b(?:src|srcset|href)\s*=").unwrap());
                    if ATTRIBUTE.is_match(html) {
                        self.report(
                            source,
                            html,
                            "HTML/JSX asset and link attributes require manual migration",
                        );
                    }
                    if let Some(parent) = stack.last_mut() {
                        parent.label_end = parent.label_end.max(span.end);
                    }
                }
                _ => {
                    if let Some(parent) = stack.last_mut() {
                        parent.label_end = parent.label_end.max(span.end);
                    }
                }
            }
        }
        for span in definitions {
            edits.push((span, String::new()));
        }
        edits.sort_by_key(|(span, _)| span.start);
        let mut out = body.to_owned();
        for (span, replacement) in edits.into_iter().rev() {
            out.replace_range(span, &replacement);
        }
        Ok(out)
    }
}

pub(crate) fn rewrite(
    tree: &DocTree,
    documents: &BTreeMap<Utf8PathBuf, String>,
    asset_source: AssetSource<'_>,
    source_urls: Option<&crate::source_urls::SourceUrls>,
    options: &ConvertOptions,
    conversion: &mut Conversion,
) -> Result<()> {
    let mut resolver = Resolver {
        tree,
        asset_source,
        source_urls,
        options,
        routes: BTreeMap::new(),
        assets: BTreeMap::new(),
        linked_assets: BTreeMap::new(),
        unmapped: Vec::new(),
        fragments: false,
    };
    let mut occupied = BTreeMap::new();
    for source in documents.keys() {
        let output = tree.output_source(source);
        zellij_core::files::relative_path(output)?;
        if output.as_str().split('/').any(|part| part.starts_with('.'))
            || output.file_name().is_some_and(|name| name.starts_with('_'))
        {
            return Err(unsafe_path(
                source,
                "document name is hidden from the engine; rename it before importing",
            ));
        }
        let target = tree
            .routes
            .get(source)
            .cloned()
            .unwrap_or_else(|| route(tree.output_source(source)));
        if let Some(previous) = occupied.insert(route_key(&target), source) {
            return Err(unsafe_path(
                source,
                format!("both {previous} and {source} would render at {target}"),
            ));
        }
        resolver.routes.insert(source.clone(), target.clone());
        if matches!(asset_source, AssetSource::Docusaurus(_))
            && source.extension() == Some("mdx")
            && !tree.root.join(source.with_extension("md")).exists()
        {
            resolver.routes.insert(source.with_extension("md"), target);
        }
    }
    for (source, raw) in documents {
        let body = crate::frontmatter::parse(raw, source)?.body;
        let first_line = raw[..raw.len() - body.len()]
            .bytes()
            .filter(|b| *b == b'\n')
            .count()
            + 1;
        let body = crate::material::normalize_at(body, first_line)
            .map_err(|error| zellij_core::Error::InvalidArgument(format!("{source}: {error}")))?
            .markdown;
        let rewritten = resolver.markdown(source, &body)?;
        let output = Utf8PathBuf::from(format!(
            "01-guide/{}.mdx",
            slug_for(tree.output_source(source))
        ));
        if let Some(file) = conversion.files.iter_mut().find(|f| f.path == output) {
            let old_body = crate::frontmatter::parse(&file.body, &file.path)?.body;
            let prefix_len = file.body.len() - old_body.len();
            file.body.truncate(prefix_len);
            let rendered = crate::headings::render(&rewritten).map_err(|error| {
                zellij_core::Error::InvalidArgument(format!("{source}: {error}"))
            })?;
            file.body.push_str(rendered.trim_start_matches('\n'));
        }
    }
    conversion.assets = resolver
        .assets
        .into_iter()
        .map(|(path, body)| OutputAsset { path, body })
        .collect();
    conversion.linked_assets = resolver
        .linked_assets
        .into_iter()
        .map(|(url, source)| LinkedAsset { source, url })
        .collect();
    conversion.unmapped.extend(resolver.unmapped);
    if resolver.fragments {
        conversion.notes.push("Link fragments and explicit heading IDs ({#id}) were retained. Review source/plugin-generated heading IDs and links to leading H1s without explicit IDs; automatic anchor rules can differ.".into());
    }
    Ok(())
}
