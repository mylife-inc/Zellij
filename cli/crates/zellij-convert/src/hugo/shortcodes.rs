//! Map literal ref and relref Markdown destinations to real source files.
//! The normal reference pass then handles deployed routes, links and titles.
use camino::{Utf8Path, Utf8PathBuf};
use regex::Regex;
use std::{
    collections::{BTreeMap, BTreeSet},
    sync::LazyLock,
};
use zellij_core::Result;

use super::{Page, note, urls};
use crate::{
    Unmapped, frontmatter,
    references::{decode, encode_path},
};

fn logical(base: &str, path: &str) -> Option<String> {
    let mut segments = Vec::new();
    for part in base.split('/').chain(path.split('/')) {
        match part {
            "" | "." => (),
            ".." => {
                segments.pop()?;
            }
            name => segments.push(urls::segment(name, false).ok()?),
        }
    }
    if let Some(last) = segments.last_mut() {
        if let Some(stem) = last
            .strip_suffix(".md")
            .or_else(|| last.strip_suffix(".markdown"))
        {
            *last = stem.to_owned();
        }
        if matches!(last.as_str(), "index" | "_index") {
            segments.pop();
        }
    }
    Some(segments.join("/"))
}

type Target<'a> = (&'a Utf8PathBuf, bool);
#[derive(Default)]
struct Index<'a> {
    paths: BTreeMap<String, Option<Target<'a>>>,
    names: BTreeMap<String, Option<Target<'a>>>,
}

impl<'a> Index<'a> {
    fn new(pages: &'a BTreeMap<Utf8PathBuf, Page>) -> Self {
        let mut index = Self::default();
        for (path, page) in pages {
            let Some(key) = logical("", path.as_str()) else {
                continue;
            };
            let name = key.rsplit('/').next().unwrap().to_owned();
            for (map, key) in [(&mut index.paths, key), (&mut index.names, name)] {
                map.entry(key)
                    .and_modify(|target| *target = None)
                    .or_insert(Some((path, page.published)));
            }
        }
        index
    }

    fn find(
        &self,
        from: &Utf8Path,
        requested: &str,
    ) -> std::result::Result<&'a Utf8PathBuf, &'static str> {
        let path = decode(requested).ok_or("invalid path")?;
        if path.starts_with("//")
            || path.contains(['\\', ':', '?', '#', '%'])
            || path.chars().any(char::is_control)
        {
            return Err("invalid path");
        }
        let directory = from.parent().unwrap();
        let base = if path.starts_with('/') {
            ""
        } else if from.file_stem() == Some("index")
            && !(path.starts_with("../") && Utf8Path::new(&path).extension().is_some())
        {
            // A leaf bundle's logical parent is above its physical directory.
            directory.parent().unwrap_or(Utf8Path::new("")).as_str()
        } else {
            directory.as_str()
        };
        let relative = logical(base, &path).ok_or("invalid path")?;
        let mut found = self.paths.get(&relative);
        if found.is_none() && !path.starts_with(['.', '/']) {
            let key = logical("", &path).ok_or("invalid path")?;
            found = self.paths.get(&key);
            if found.is_none() && !path.contains('/') && !key.is_empty() {
                found = self.names.get(&key);
            }
        }
        match found {
            Some(Some((source, true))) => Ok(*source),
            Some(Some((_, false))) => Err("target not imported"),
            Some(None) => Err("ambiguous target"),
            None => Err("target not found"),
        }
    }
}

fn relative(from: &Utf8Path, to: &Utf8Path) -> String {
    let source: Vec<_> = from.as_str().split('/').collect();
    let target: Vec<_> = to.as_str().split('/').collect();
    let shared = source[..source.len() - 1]
        .iter()
        .zip(&target[..target.len() - 1])
        .take_while(|(a, b)| a == b)
        .count();
    format!(
        "{}{}",
        "../".repeat(source.len() - 1 - shared),
        encode_path(&target[shared..].join("/"))
    )
}

pub(super) fn rewrite(
    pages: &BTreeMap<Utf8PathBuf, Page>,
    documents: &mut BTreeMap<Utf8PathBuf, String>,
    warnings: &mut Vec<Unmapped>,
) -> Result<bool> {
    static LINK: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(
        r##"(?m)(?:\]\([ \t]*|^ {0,3}\[[^\]\r\n]+\]:[ \t]*)(\{\{([<%])\s*(?:relref|ref)\s+(?:path\s*=\s*)?(?:"([^"\r\n]+)"|([^<>{}%\s"']+))\s*([>%])\}\})"##
    ).unwrap()
    });
    let index = Index::new(pages);
    let mut mapped = false;
    for (source, raw) in documents {
        let body = frontmatter::parse(raw, source)?.body;
        if !body.contains("{{") && !body.contains("{%") {
            continue;
        }
        let mut literal = crate::fences::literal_positions(body);
        let mut messages = BTreeSet::new();
        let mut output = raw[..raw.len() - body.len()].to_owned();
        let mut offset = 0;
        for caps in LINK.captures_iter(body) {
            let tag = caps.get(1).unwrap();
            if literal(tag.start()) || !matches!((&caps[2], &caps[5]), ("<", ">") | ("%", "%")) {
                continue;
            }
            // Do not map image URLs, prose or concatenated shortcode paths.
            // The optional fragment outside the shortcode remains Markdown.
            let link = caps.get(0).unwrap();
            let tail = &body[tag.end()..];
            if link.as_str().starts_with(']') {
                let Some((before, _)) = body[..link.start()].rsplit_once('[') else {
                    continue;
                };
                if before.ends_with('!') || !tail.starts_with([')', '#', '?', ' ', '\t']) {
                    continue;
                }
            } else if !tail.is_empty() && !tail.starts_with(['#', '?', ' ', '\t', '\r', '\n']) {
                continue;
            }
            let input = caps.get(3).or_else(|| caps.get(4)).unwrap().as_str();
            let (path, suffix) = input.split_at(input.find(['?', '#']).unwrap_or(input.len()));
            if suffix.contains(['<', '>', '{', '}', '\\', '(', ')', '"'])
                || suffix.chars().any(char::is_whitespace)
            {
                messages.insert("unsupported suffix");
                continue;
            }
            let destination = if path.is_empty() {
                if !suffix.starts_with('#') {
                    messages.insert("missing path");
                    continue;
                }
                String::new()
            } else {
                match index.find(source, path) {
                    Ok(target) => relative(source, target),
                    Err(issue) => {
                        messages.insert(issue);
                        continue;
                    }
                }
            };
            output.push_str(&body[offset..tag.start()]);
            output.push_str(&destination);
            output.push_str(suffix);
            offset = tag.end();
            mapped = true;
        }
        output.push_str(&body[offset..]);
        drop(literal);
        *raw = output;
        for reason in messages {
            note(
                warnings,
                source,
                format!("ref/relref {reason}. Review the original shortcode."),
            );
        }
        let remaining = frontmatter::parse(raw, source)?.body;
        let mut protected = crate::fences::literal_positions(remaining);
        static MARKER: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\{[{%]").unwrap());
        if MARKER.find_iter(remaining).any(|m| !protected(m.start())) {
            note(
                warnings,
                source,
                "shortcodes and template expressions remain literal text and require manual migration",
            );
        }
    }
    Ok(mapped)
}
