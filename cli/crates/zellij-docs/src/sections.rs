//! Linear reading order for portable pages and book manuscripts. The embedded
//! engine catalog owns the names. Layout and playback are intentionally absent.
//! Keep Markdown as Markdown until the common link, math and citation passes.
use pulldown_cmark::{Event, Options, Parser, Tag};
use regex::Regex;
use std::{collections::BTreeMap, sync::LazyLock};
use zellij_core::{Error, Result, schema::markdown_presets};

fn invalid(line: usize, reason: &str) -> Error {
    Error::InvalidArgument(format!("line {line}: {reason}"))
}

static OPEN: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(concat!(
        r"^(?:(::: +|@)([a-z]+)(?:\s+(.*))?",
        r"|<([A-Z][a-z]+)(?:\s+([^>]*))?>)$",
    ))
    .unwrap()
});
static DIRECTIVE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(concat!(
        r"^(?:(::|@)([a-z]+)(?:\s+(.*))?",
        r"|<([A-Z][a-z]+)(?:\s+([^>]*?))?\s*/>|<Actions>(.+)</Actions>)$",
    ))
    .unwrap()
});
static UNIT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^[a-zA-Z][a-zA-Z0-9-]{0,19}$").unwrap());
static SCHEME: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)^(?:https?://|mailto:|tel:)").unwrap());

fn family(name: &str) -> bool {
    markdown_presets().iter().any(|p| {
        p["name"]
            .as_str()
            .unwrap()
            .split_whitespace()
            .next()
            .unwrap()
            .eq_ignore_ascii_case(name)
    })
}

fn closing(line: &str) -> bool {
    matches!(line, ":::" | "@end")
        || line
            .strip_prefix("</")
            .and_then(|s| s.strip_suffix('>'))
            .is_some_and(family)
}

static FIELD: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"^([a-z]+)=(?:"([#\w./%, -]+)"|'([#\w./%, -]+)'|([#\w./%-]+))(?:\s+|$)"#).unwrap()
});
static SHORT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(!?)\[([^\[\]\r\n]+?)[ \t]::[ \t]+([^\s\[\]]+)\]").unwrap());
static UNSAFE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)[\x00-\x20<>{}\\]|&(?:#\w+|[a-z]+);").unwrap());

fn fields(
    mut args: &str,
    line: usize,
    positional: Option<&'static str>,
) -> Result<BTreeMap<String, String>> {
    let mut map = BTreeMap::new();
    if let Some(key) = positional
        && let Some(first) = args.split_whitespace().next()
        && !first.contains('=')
    {
        map.insert(key.to_owned(), first.to_owned());
        args = args[first.len()..].trim_start();
    }
    while !args.is_empty() {
        let caps = FIELD
            .captures(args)
            .ok_or_else(|| invalid(line, "use literal name=value settings"))?;
        let value = caps.iter().skip(2).flatten().next().unwrap().as_str();
        if map.insert(caps[1].into(), value.into()).is_some() {
            return Err(invalid(line, "duplicate section setting"));
        }
        args = &args[caps[0].len()..];
    }
    Ok(map)
}

// A standalone component tag would otherwise begin a CommonMark HTML block,
// masking any adjacent code fence. Keep byte positions in this scanning copy.
fn protected(body: &str, options: Options) -> Vec<bool> {
    let mut scan = String::with_capacity(body.len());
    for raw in body.split_inclusive('\n') {
        let line = raw.trim_end();
        if line.starts_with('<')
            && (OPEN.is_match(line) || DIRECTIVE.is_match(line) || closing(line))
        {
            scan.push('!');
            scan.push_str(&raw[1..]);
        } else {
            scan.push_str(raw);
        }
    }
    let mut mask = vec![false; scan.len()];
    let parser = Parser::new_ext(&scan, options);
    for (_, def) in parser.reference_definitions().iter() {
        mask[def.span.clone()].fill(true);
    }
    for (event, range) in parser.into_offset_iter() {
        if matches!(
            event,
            Event::Code(_)
                | Event::InlineMath(_)
                | Event::DisplayMath(_)
                | Event::Start(
                    Tag::CodeBlock(_) | Tag::HtmlBlock | Tag::Link { .. } | Tag::Image { .. }
                )
        ) {
            mask[range].fill(true);
        }
    }
    mask
}

fn shorthand(text: &str, mask: &[bool], line: usize) -> Result<String> {
    let mut output = String::new();
    let mut last = 0;
    for caps in SHORT.captures_iter(text) {
        let span = caps.get(0).unwrap().range();
        let label = caps[2].trim();
        let href = &caps[3];
        if mask[span.clone()].contains(&true)
            || href.ends_with('\\')
            || text[span.end..].starts_with(['(', '['])
            || text[..span.start]
                .bytes()
                .rev()
                .take_while(|&c| c == b'\\')
                .count()
                % 2
                == 1
            || label.is_empty()
            || label.contains(['<', '>', '{', '}', '\\'])
        {
            continue;
        }
        let prefix = href.split(['/', '?', '#']).next().unwrap();
        if UNSAFE.is_match(href) || (prefix.contains(':') && !SCHEME.is_match(href)) {
            return Err(invalid(line, "unsupported shorthand link destination"));
        }
        output.push_str(&text[last..span.start]);
        let href = href.replace('(', "%28").replace(')', "%29");
        output.push_str(&format!("{}[{label}]({href})", &caps[1]));
        last = span.end;
    }
    output.push_str(&text[last..]);
    Ok(output)
}

struct Block {
    start: usize,
    close: String,
    marker: &'static str,
    unit: Option<String>,
}

fn opening(text: &str, line: usize) -> Result<Option<Block>> {
    let Some(caps) = OPEN.captures(text) else {
        return Ok(None);
    };
    let tag = caps.get(4).is_some();
    let name = caps.get(4).or_else(|| caps.get(2)).unwrap().as_str();
    let kind = name.to_ascii_lowercase();
    let catalog = markdown_presets();
    if !family(name) || text.ends_with("/>") {
        return Ok(None);
    }
    let at = caps.get(1).is_some_and(|m| m.as_str() == "@");
    let raw = caps
        .get(5)
        .or_else(|| caps.get(3))
        .map_or("", |m| m.as_str().trim());
    // Ordinary mentions such as "@hero wrote this" are still prose.
    if at
        && !raw.is_empty()
        && !raw.contains('=')
        && !catalog.iter().any(|p| p["name"] == format!("{kind} {raw}"))
    {
        return Ok(None);
    }
    let mut values = fields(raw, line, (!tag).then_some("variant"))?;
    let preset = match values.remove("variant") {
        Some(variant) => format!("{kind} {variant}"),
        None => kind.clone(),
    };
    if !catalog.iter().any(|p| p["name"] == preset) {
        return Err(invalid(
            line,
            &format!("unknown or incomplete preset {preset}"),
        ));
    }
    let unit = values.remove("unit");
    if (kind == "benchmark") != unit.is_some() || unit.as_deref().is_some_and(|u| !UNIT.is_match(u))
    {
        return Err(invalid(
            line,
            "only benchmarks require a unit, such as unit=fps",
        ));
    }
    for (key, value) in values {
        let allowed: &[&str] = match key.as_str() {
            "columns" => &["1", "2", "3", "4", "5", "6"],
            "align" => &["start", "center", "end"],
            "background" => &["none", "glow"],
            "surface" => &["plain", "soft", "dark"],
            "motion" => &["none", "auto"],
            _ => &[],
        };
        if !allowed.contains(&value.as_str()) {
            return Err(invalid(
                line,
                &format!("invalid section setting {key}={value}"),
            ));
        }
    }
    let (marker, close) = if tag {
        ("<", format!("</{name}>"))
    } else if at {
        ("@", "@end".into())
    } else {
        ("::", ":::".into())
    };
    Ok(Some(Block {
        start: line,
        marker,
        close,
        unit,
    }))
}

fn directive(text: &str, block: &mut Block, line: usize) -> Result<Option<String>> {
    let Some(caps) = DIRECTIVE.captures(text) else {
        return Ok(None);
    };
    let marker = caps.get(1).map_or("<", |m| m.as_str());
    let name = caps
        .get(4)
        .or_else(|| caps.get(2))
        .map_or("actions", |m| m.as_str())
        .to_ascii_lowercase();
    let args = caps
        .get(6)
        .or_else(|| caps.get(5))
        .or_else(|| caps.get(3))
        .map_or("", |m| m.as_str().trim());
    if !matches!(
        name.as_str(),
        "layout"
            | "appearance"
            | "behavior"
            | "title"
            | "cell"
            | "row"
            | "swatch"
            | "point"
            | "layer"
            | "film"
            | "clip"
            | "views"
            | "data"
            | "choices"
            | "bars"
            | "facts"
            | "group"
            | "more"
            | "actions"
    ) {
        return if marker == "::" && marker == block.marker {
            Err(invalid(line, "unknown section directive"))
        } else {
            Ok(None)
        };
    }
    if marker != block.marker {
        return Err(invalid(
            line,
            "use matching directives in one section syntax",
        ));
    }
    if name == "actions" {
        let mut links = 0;
        let mut inside = false;
        for e in Parser::new(args) {
            match e {
                Event::Start(Tag::Link { .. }) => {
                    links += 1;
                    inside = true;
                }
                Event::End(pulldown_cmark::TagEnd::Link) => inside = false,
                Event::Start(Tag::Paragraph) | Event::End(pulldown_cmark::TagEnd::Paragraph) => (),
                Event::Text(t) if t.trim().is_empty() => (),
                _ if inside => (),
                _ => return Err(invalid(line, "provide action links separated by spaces")),
            }
        }
        if links == 0 {
            return Err(invalid(line, "provide action links separated by spaces"));
        }
        return Ok(Some(format!("\n{args}\n")));
    }
    let mut values = fields(args, line, (name == "layout").then_some("layout"))?;
    match name.as_str() {
        "group" => {
            let group = values
                .get("name")
                .ok_or_else(|| invalid(line, "missing group name"))?;
            return Ok(Some(format!("\n**{group}**\n")));
        }
        "bars" | "facts" => {
            let value = values
                .remove("unit")
                .ok_or_else(|| invalid(line, "missing chart unit"))?;
            if !UNIT.is_match(&value)
                || block
                    .unit
                    .as_ref()
                    .is_some_and(|previous| previous != &value)
            {
                return Err(invalid(line, "chart units disagree"));
            }
            block.unit = Some(value);
        }
        _ => (),
    }
    Ok(Some(String::new()))
}

pub(crate) fn reading_order(body: String, options: Options, offset: usize) -> Result<String> {
    if !body.contains("::") && !body.lines().any(|l| l.starts_with(['@', '<'])) {
        return Ok(body);
    }
    let mask = protected(&body, options);
    let mut stack: Vec<Block> = vec![];
    let mut count = 0;
    let mut pos = 0;
    let mut output = String::with_capacity(body.len());
    for (i, raw) in body.split_inclusive('\n').enumerate() {
        let line = i + offset + 1;
        let protected = &mask[pos..pos + raw.len()];
        pos += raw.len();
        let text = shorthand(raw, protected, line)?;
        let mark = if protected[0] { "" } else { text.trim_end() };
        if let Some(top) = stack.last()
            && closing(mark)
        {
            if mark != top.close {
                return Err(invalid(line, &format!("expected {}", top.close)));
            }
            if let Some(unit) = &top.unit {
                output.push_str(&format!("\nUnit: {unit}\n"));
            }
            stack.pop();
            output.push('\n');
        } else if let Some(block) = opening(mark, line)? {
            if stack.last().is_some_and(|top| top.marker != block.marker) {
                return Err(invalid(line, "use one syntax within a nested section"));
            }
            count += 1;
            if count > 128 || stack.len() >= 8 {
                return Err(invalid(line, "limit sections to 8 levels and 128 blocks"));
            }
            stack.push(block);
            output.push('\n');
        } else if let Some(block) = stack.last_mut()
            && let Some(value) = directive(mark, block, line)?
        {
            output.push_str(&value);
            output.push('\n');
        } else {
            output.push_str(&text)
        }
    }
    if let Some(block) = stack.last() {
        return Err(invalid(
            block.start,
            &format!("unclosed section, expected {}", block.close),
        ));
    }
    Ok(output)
}
