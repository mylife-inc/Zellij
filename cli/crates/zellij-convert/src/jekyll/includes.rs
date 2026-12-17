//! Literal Jekyll includes run before Markdown. Never guess which branch of
//! a Liquid template would render, even when it contains a literal filename.
use camino::{Utf8Path, Utf8PathBuf};
use regex::Regex;
use std::{collections::BTreeMap, sync::LazyLock};
use zellij_core::{Result, files};

use super::{invalid, report};
use crate::{Unmapped, frontmatter};

struct Reader<'a> {
    root: &'a Utf8Path,
    excludes: &'a [Utf8PathBuf],
    data: &'a Utf8Path,
    destination: &'a Utf8Path,
    stack: Vec<Utf8PathBuf>,
    reads: usize,
    bytes_left: usize,
}

enum Part<'a> {
    Text(&'a str),
    Include { relative: bool, name: &'a str },
}

/// Classify the entire input before any include read. A conditional may
/// surround a tag, and variables in included files can depend on the caller.
fn parts(mut input: &str) -> Result<Option<Vec<Part<'_>>>> {
    static MARK: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\{[%{]").unwrap());
    static RAW_END: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\{%\s*endraw\s*%\}").unwrap());
    static COMMENT_END: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"\{%\s*endcomment\s*%\}").unwrap());
    let mut parts = Vec::new();
    while let Some(token) = MARK.find(input) {
        if parts.len() >= 20_000 {
            return Err(invalid("too many Liquid tags in one file"));
        }
        parts.push(Part::Text(&input[..token.start()]));
        if token.as_str() == "{{" {
            return Ok(None);
        }
        let Some((tag, rest)) = input[token.end()..].split_once("%}") else {
            return Ok(None);
        };
        input = rest;
        let tag = tag.trim();
        if matches!(tag, "raw" | "comment") {
            let end = if tag == "raw" { &RAW_END } else { &COMMENT_END };
            let Some(close) = end.find(input) else {
                return Ok(None);
            };
            if tag == "raw" {
                parts.push(Part::Text(&input[..close.start()]));
            } else {
                // A nested comment could close later. Do not read a hidden
                // include after the first closer.
                static COMMENT: LazyLock<Regex> =
                    LazyLock::new(|| Regex::new(r"\{%\s*-?\s*comment\b").unwrap());
                if COMMENT.is_match(&input[..close.start()]) {
                    return Ok(None);
                }
            }
            input = &input[close.end()..];
            continue;
        }
        let mut tokens = tag.split_whitespace();
        let (Some(kind @ ("include" | "include_relative")), Some(name), None) =
            (tokens.next(), tokens.next(), tokens.next())
        else {
            return Ok(None);
        };
        if name.contains(['{', '}', '"', '\'']) {
            return Ok(None);
        }
        parts.push(Part::Include {
            relative: kind == "include_relative",
            name,
        });
    }
    parts.push(Part::Text(input));
    Ok(Some(parts))
}

impl Reader<'_> {
    fn target(
        &self,
        page: &Utf8Path,
        name: &str,
        relative: bool,
    ) -> Result<(Utf8PathBuf, Utf8PathBuf)> {
        let unsafe_name =
            || invalid("include must name a local text fragment in an allowed directory");
        let name = name.strip_prefix("./").unwrap_or(name);
        if name.len() > 4096
            || name.chars().any(char::is_control)
            || name.split('/').any(|part| {
                part.starts_with('.')
                    || part.ends_with('~')
                    || [
                        "node_modules",
                        "vendor",
                        "_data",
                        "_layouts",
                        "_plugins",
                        "_site",
                        "_posts",
                        "_drafts",
                    ]
                    .iter()
                    .any(|s| part.eq_ignore_ascii_case(s))
            })
        {
            return Err(unsafe_name());
        }
        files::relative_path(Utf8Path::new(name))?;
        let base = if relative {
            page.parent().unwrap().as_str()
        } else {
            "_includes"
        };
        let target: Utf8PathBuf = if base.is_empty() {
            name.into()
        } else {
            format!("{base}/{name}").into()
        };
        let within = |path: &Utf8Path, base: &Utf8Path| {
            let key = crate::references::route_key(path.as_str());
            let dir = crate::references::route_key(base.as_str());
            Utf8Path::new(&key).starts_with(Utf8Path::new(&dir))
        };
        let full = files::contained_path(self.root, &target)?;
        if self.excludes.iter().any(|p| within(&target, p))
            || within(&full, self.destination)
            || within(&full, self.data)
        {
            return Err(unsafe_name());
        }
        Ok((target, full))
    }

    fn expand(&mut self, page: &Utf8Path, input: &str, output: &mut String) -> Result<bool> {
        let Some(parts) = parts(input)? else {
            return Ok(false);
        };
        for part in parts {
            match part {
                Part::Text(text) => output.push_str(text),
                Part::Include { relative, name } => {
                    let (target, full) = self.target(page, name, relative)?;
                    if !matches!(
                        target.extension(),
                        Some("md" | "markdown" | "html" | "htm" | "txt")
                    ) {
                        return Ok(false);
                    }
                    if self.stack.len() >= 32
                        || self.reads >= 10_000
                        || self.stack.contains(&target)
                        || target == page
                    {
                        return Err(invalid(format!(
                            "recursive include or expansion limit at {target}"
                        )));
                    }
                    self.reads += 1;
                    let text = crate::read_local_text(&full, self.bytes_left, invalid)?;
                    self.bytes_left -= text.len();
                    let text = text.strip_prefix('\u{feff}').unwrap_or(&text);
                    // A page with front matter might be unpublished, scheduled
                    // or excluded. Never promote it through a fragment.
                    if text.lines().next() == Some("---") {
                        return Err(invalid(format!(
                            "{target}: use a fragment without front matter"
                        )));
                    }
                    self.stack.push(target);
                    let complete = self.expand(page, text, output)?;
                    self.stack.pop();
                    if !complete {
                        return Ok(false);
                    }
                }
            }
        }
        Ok(true)
    }
}

pub(super) fn expand(
    root: &Utf8Path,
    data: &Utf8Path,
    destination: &Utf8Path,
    excludes: &[Utf8PathBuf],
    documents: &mut BTreeMap<Utf8PathBuf, String>,
    unmapped: &mut Vec<Unmapped>,
) -> Result<bool> {
    let mut reader = Reader {
        root,
        data,
        destination,
        excludes,
        stack: Vec::new(),
        reads: 0,
        bytes_left: 64 * 1024 * 1024,
    };
    let mut included = false;
    for (page, raw) in documents {
        let meta = frontmatter::parse(raw, page)?;
        if !meta.body.contains("{%") && !meta.body.contains("{{") {
            continue;
        }
        let mut output = String::new();
        let before = reader.reads;
        if meta.boolean("render_with_liquid")? == Some(false)
            || !reader
                .expand(page, meta.body, &mut output)
                .map_err(|e| invalid(format!("{page}: {e}")))?
        {
            report(
                unmapped,
                page,
                "Liquid expressions or unsupported includes require manual migration. Directives on this page were left literal.",
            );
            continue;
        }
        included |= before != reader.reads;
        raw.truncate(raw.len() - meta.body.len());
        raw.push_str(&output);
    }
    Ok(included)
}
