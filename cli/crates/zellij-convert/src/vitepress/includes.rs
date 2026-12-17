//! VitePress 1.x processes includes in text, then recognizes snippet blocks
//! in the assembled page. Only the first pass recurses into its inputs.
use std::{collections::BTreeMap, sync::LazyLock};

use camino::{Utf8Path, Utf8PathBuf};
use pulldown_cmark::{Event, Parser, Tag};
use regex::Regex;
use zellij_core::{Result, files};

use super::invalid;
use crate::{Unmapped, frontmatter};

mod selection;

const MAX_DEPTH: usize = 32;
const MAX_READS: usize = 10_000;
const MAX_BYTES: usize = 64 * 1024 * 1024;

struct Expander<'a> {
    root: &'a Utf8Path,
    remaining: usize,
    reads: usize,
    stack: Vec<Utf8PathBuf>,
}

pub(super) fn expand(
    root: &Utf8Path,
    documents: &mut BTreeMap<Utf8PathBuf, String>,
    unmapped: &mut Vec<Unmapped>,
) -> Result<bool> {
    let mut expander = Expander {
        root,
        remaining: MAX_BYTES,
        reads: 0,
        stack: Vec::new(),
    };
    for (page, raw) in documents {
        let body = frontmatter::parse(raw, page)?.body;
        if !body.contains("@include:") && !body.contains("<<<") {
            continue;
        }
        let before = expander.reads;
        let mut markdown = String::new();
        expander.markdown(page, body, &mut markdown)?;
        let mut expanded = expander.snippets(page, markdown, unmapped)?;
        if expander.reads != before {
            let prefix = &raw[..raw.len() - body.len()];
            // A divider or selected YAML excerpt must not become page metadata.
            if prefix.trim_start_matches('\u{feff}').is_empty()
                && expanded.lines().next() == Some("---")
            {
                expanded.insert(0, '\n');
            }
            *raw = format!("{prefix}{expanded}");
        }
    }
    Ok(expander.reads != 0)
}

fn resolve(root: &Utf8Path, from: &Utf8Path, path: &str) -> Result<Utf8PathBuf> {
    let unsafe_path = || invalid(format!("{from}: expected a local file inside srcDir"));
    if path.len() > 4096 || path.chars().any(char::is_control) || path.contains(['\\', ':']) {
        return Err(unsafe_path());
    }
    let mut parts: Vec<_> = from.as_str().split('/').collect();
    parts.pop();
    let relative = if let Some(rooted) = path.strip_prefix('@') {
        parts.clear();
        rooted.strip_prefix('/').unwrap_or(rooted)
    } else {
        path
    };
    // Check a directory before cancelling it with "..". Otherwise a symlink
    // or nonexistent directory could silently select the wrong source file.
    let mut added = 0usize;
    for part in relative.split('/') {
        match part {
            "." => (),
            ".." if !parts.is_empty() => {
                if added > 0 {
                    let parent = files::contained_path(root, Utf8Path::new(&parts.join("/")))
                        .map_err(|e| invalid(format!("{from}: {e}")))?;
                    if !parent.is_dir() {
                        return Err(unsafe_path());
                    }
                    added -= 1;
                }
                parts.pop();
            }
            name if name.is_empty()
                || name.starts_with('.')
                || name.eq_ignore_ascii_case("node_modules") =>
            {
                return Err(unsafe_path());
            }
            _ => {
                parts.push(part);
                added += 1;
            }
        }
    }
    if parts.is_empty() {
        return Err(unsafe_path());
    }
    Ok(parts.join("/").into())
}

impl Expander<'_> {
    fn read(&mut self, from: &Utf8Path, path: &str) -> Result<(Utf8PathBuf, String)> {
        let target = resolve(self.root, from, path)?;
        self.reads += 1;
        if self.reads > MAX_READS {
            return Err(invalid(format!("{from}: too many includes or snippets")));
        }
        let full = files::contained_path(self.root, &target)
            .map_err(|e| invalid(format!("{from}: {e}")))?;
        let text =
            crate::read_local_text(&full, self.remaining, |e| invalid(format!("{from}: {e}")))?;
        self.remaining -= text.len();
        Ok((target, text))
    }

    fn markdown(&mut self, from: &Utf8Path, mut input: &str, output: &mut String) -> Result<()> {
        static START: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"<!--\s*@include:").unwrap());
        if self.stack.len() > MAX_DEPTH || self.stack.iter().any(|p| p == from) {
            return Err(invalid(format!(
                "{from}: recursive or too deeply nested Markdown include"
            )));
        }
        self.stack.push(from.to_owned());
        while let Some(start) = START.find(input) {
            output.push_str(&input[..start.start()]);
            let (spec, rest) = input[start.end()..]
                .split_once("-->")
                .ok_or_else(|| invalid(format!("{from}: unterminated @include")))?;
            let (path, region, range) = selection::parse(from, spec.trim())?;
            let (file, text) = self.read(from, path)?;
            if region.is_none() && range.is_none() {
                let body = if file.extension() == Some("md") {
                    frontmatter::parse(&text, &file)?.body
                } else {
                    &text
                };
                self.markdown(&file, body, output)?;
            } else {
                let excerpt = selection::excerpt(&text, region, range, false)
                    .map_err(|e| invalid(format!("{from}: {file}: {e}")))?;
                self.markdown(&file, &excerpt, output)?;
            }
            input = rest;
        }
        output.push_str(input);
        self.stack.pop();
        Ok(())
    }

    fn snippets(
        &mut self,
        page: &Utf8Path,
        input: String,
        unmapped: &mut Vec<Unmapped>,
    ) -> Result<String> {
        if !input.contains("<<<") {
            return Ok(input);
        }
        // Do not expand examples in code, multi-line inline spans or comments.
        let mut protected = Parser::new(&input)
            .into_offset_iter()
            .filter_map(|(event, span)| {
                matches!(
                    event,
                    Event::Start(Tag::CodeBlock(_) | Tag::HtmlBlock)
                        | Event::Code(_)
                        | Event::InlineHtml(_)
                )
                .then_some(span)
            })
            .peekable();
        let mut output = String::new();
        let mut offset = 0;
        let mut review = false;
        for line in input.split_inclusive('\n') {
            let trimmed = line.trim_start_matches(' ');
            let indent = line.len() - trimmed.len();
            let at = offset + indent;
            offset += line.len();
            while protected.peek().is_some_and(|span| span.end <= at) {
                protected.next();
            }
            if indent > 3
                || protected.peek().is_some_and(|span| span.start <= at)
                || !trimmed.starts_with("<<<")
            {
                output.push_str(line);
                continue;
            }
            let spec = trimmed[3..].trim();
            let snippet = Snippet::parse(spec).map_err(|e| invalid(format!("{page}: {e}")))?;
            let (file, text) = self.read(page, snippet.path)?;
            let code = if snippet.region.is_some() {
                selection::excerpt(&text, snippet.region, None, true)
                    .map_err(|e| invalid(format!("{page}: {file}: {e}")))?
            } else {
                text.replace("\r\n", "\n")
            };
            review |= snippet
                .write(&file, &code, &mut output)
                .map_err(|e| invalid(format!("{page}: {file}: {e}")))?;
        }
        if review {
            unmapped.push(Unmapped {
                source: page.to_owned(),
                reason: "Review VitePress snippet presentation. Custom line numbering, extra attributes, diagram languages or unsupported titles require manual formatting.".into(),
            });
        }
        Ok(output)
    }
}

struct Snippet<'a> {
    path: &'a str,
    region: Option<&'a str>,
    title: Option<&'a str>,
    highlights: Option<&'a str>,
    language: Option<&'a str>,
    review: bool,
}

impl<'a> Snippet<'a> {
    fn parse(spec: &'a str) -> std::result::Result<Self, &'static str> {
        static SPEC: LazyLock<Regex> = LazyLock::new(|| {
            Regex::new(r"^([^#{}\[\]]+?)(?:#([\w-]+))?\s*(?:\{([^{}]*)\})?\s*(?:\[([^\]]+)\])?$")
                .unwrap()
        });
        if spec.len() > 4096 {
            return Err("snippet directive too long");
        }
        let fields = SPEC.captures(spec).ok_or("invalid <<< snippet directive")?;
        let field = |i| fields.get(i).map(|m| m.as_str());
        let mut options = field(3).unwrap_or("").split_whitespace().peekable();
        let highlights = options.next_if(|s| s.starts_with(|ch: char| ch.is_ascii_digit()));
        let lang = options.next();
        let language = lang
            .and_then(|s| s.split(':').next())
            .filter(|s| !s.is_empty());
        if language.is_some_and(|name| {
            !name
                .chars()
                .all(|ch| ch.is_ascii_alphanumeric() || "_+.#-".contains(ch))
        }) {
            return Err("invalid snippet language");
        }
        Ok(Self {
            path: fields.get(1).unwrap().as_str().trim_end(),
            region: field(2),
            title: field(4),
            highlights,
            language,
            review: lang.is_some_and(|s| s.contains(':')) || options.next().is_some(),
        })
    }

    fn write(
        &self,
        file: &Utf8Path,
        code: &str,
        out: &mut String,
    ) -> std::result::Result<bool, &'static str> {
        let mut review = self.review;
        let mut lang = self.language.or_else(|| file.extension()).unwrap_or("text");
        if !lang
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || "_+.#-".contains(ch))
            || matches!(
                lang.to_ascii_lowercase().as_str(),
                "" | "mermaid" | "mindmap" | "math"
            )
        {
            lang = "text";
            review = true;
        }
        // Only a line made of fence characters could close the generated
        // block. Bound the delimiter size even for long runs in pasted code.
        let width = code
            .split(['\n', '\r'])
            .map(str::trim)
            .filter(|s| s.bytes().all(|b| b == b'~'))
            .map(str::len)
            .max()
            .unwrap_or(0)
            + 1;
        if width > 1024 {
            return Err("snippet requires an excessively long fence");
        }
        let fence = "~".repeat(width.max(3));
        out.push_str(&fence);
        out.push_str(lang);
        if let Some(lines) = self.highlights {
            selection::check_highlights(lines, code.lines().count())?;
            out.push_str(&format!(" {{{lines}}}"));
        }
        if let Some(title) = self.title.or_else(|| file.file_name()) {
            if title.contains(['"', '{', '}', '\\', '&']) || title.chars().any(char::is_control) {
                review = true;
            } else {
                out.push_str(&format!(" title=\"{title}\""));
            }
        }
        out.push('\n');
        out.push_str(code);
        if !code.is_empty() && !code.ends_with('\n') {
            out.push('\n');
        }
        out.push_str(&fence);
        out.push('\n');
        Ok(review)
    }
}
