//! Line selections and named regions shared by both VitePress directives.
use std::sync::LazyLock;

use camino::Utf8Path;
use regex::Regex;
use zellij_core::Result;

use super::invalid;

type Selection<'a> = (&'a str, Option<&'a str>, Option<&'a str>);

pub(super) fn parse<'a>(from: &Utf8Path, spec: &'a str) -> Result<Selection<'a>> {
    static SPEC: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"^([^#{}]+?)(?:#([\w-]+))?(?:\{([0-9]*,[0-9]*)\})?$").unwrap()
    });
    let parts = SPEC
        .captures(spec)
        .ok_or_else(|| invalid(format!("{from}: invalid @include path, region or range")))?;
    Ok((
        parts.get(1).unwrap().as_str(),
        parts.get(2).map(|m| m.as_str()),
        parts.get(3).map(|m| m.as_str()),
    ))
}

fn number(value: &str, max: usize) -> std::result::Result<usize, &'static str> {
    value
        .parse()
        .ok()
        .filter(|n| (1..=max).contains(n))
        .ok_or("line number outside excerpt")
}

pub(super) fn check_highlights(spec: &str, count: usize) -> std::result::Result<(), &'static str> {
    // The site's highlighter expands ranges. Bound total work even if the
    // same large range appears multiple times.
    let mut remaining = 100_000usize;
    for group in spec.split(',') {
        let (start, end) = group.split_once('-').unwrap_or((group, group));
        let length = number(end, count)?
            .checked_sub(number(start, count)?)
            .ok_or("reversed snippet highlight range")?
            + 1;
        remaining = remaining
            .checked_sub(length)
            .ok_or("too many highlighted lines")?;
    }
    Ok(())
}

// Identify the comment family as well as the label. A marker in an example
// in another language must not terminate the requested region.
fn marker(line: &str) -> Option<(&str, bool, &str)> {
    static MARKER: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(
            r"^(//|/\*|<!--|#pragma|::#|#) *#?((?i:end) *)?(?i:region) +([\w*-]+) *(-->|\*/)?$",
        )
        .unwrap()
    });
    let parts = MARKER.captures(line.trim())?;
    let style = parts.get(1)?.as_str();
    let closer = match style {
        "<!--" => Some("-->"),
        "/*" => Some("*/"),
        _ => None,
    };
    (parts.get(4).map(|s| s.as_str()) == closer).then(|| {
        (
            style,
            parts.get(2).is_some(),
            parts.get(3).unwrap().as_str(),
        )
    })
}

pub(super) fn excerpt(
    input: &str,
    region: Option<&str>,
    range: Option<&str>,
    code: bool,
) -> std::result::Result<String, &'static str> {
    if input.bytes().filter(|b| *b == b'\n').count() >= 1_000_000 {
        return Err("too many lines in excerpt source");
    }
    let mut lines: Vec<_> = input
        .split('\n')
        .map(|s| s.strip_suffix('\r').unwrap_or(s))
        .collect();
    if let Some(name) = region {
        let (first, family) = lines
            .iter()
            .enumerate()
            .find_map(|(i, line)| {
                let (family, close, label) = marker(line)?;
                (!close && label == name).then_some((i + 1, family))
            })
            .ok_or("named region not found")?;
        let len = lines[first..]
            .iter()
            .position(|line| marker(line) == Some((family, true, name)))
            .ok_or("named region has no matching end")?;
        lines.truncate(first + len);
        lines.drain(..first);
        if code {
            lines.retain(|line| !marker(line).is_some_and(|m| m.0 == family));
            let indent = lines
                .iter()
                .filter(|line| !line.trim_matches([' ', '\t']).is_empty())
                .map(|line| line.len() - line.trim_start_matches([' ', '\t']).len())
                .min()
                .unwrap_or(0);
            for line in &mut lines {
                *line = line.get(indent..).unwrap_or("");
            }
        }
    }
    let mut selected = lines.as_slice();
    if let Some(range) = range {
        let (start, end) = range.split_once(',').ok_or("invalid line range")?;
        let first = if start.is_empty() {
            1
        } else {
            number(start, lines.len())?
        };
        let last = if end.is_empty() {
            lines.len()
        } else {
            number(end, lines.len())?
        };
        if last < first {
            return Err("empty or reversed line range");
        }
        selected = &lines[first - 1..last];
    }
    Ok(selected.join("\n"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn named_excerpts_pair_comment_styles_and_dedent_only_code() {
        for (open, close) in [
            ("// #region test", "// #endregion test"),
            ("/* #region test */", "/* #endregion test */"),
            ("#pragma region test", "#pragma endregion test"),
            ("<!-- region test -->", "<!-- endregion test -->"),
            ("#Region test", "#End Region test"),
            ("# region test", "# endregion test"),
        ] {
            let raw = format!("before\r\n{open}\r\n  hello\r\n    world\r\n{close}\r\nafter");
            assert_eq!(
                excerpt(&raw, Some("test"), None, true).unwrap(),
                "hello\n  world"
            );
            assert_eq!(
                excerpt(&raw, Some("test"), Some("2,2"), false).unwrap(),
                "    world"
            );
        }
        assert!(excerpt("// region x\nbody\n# endregion x", Some("x"), None, true).is_err());
    }

    #[test]
    fn highlights_are_bounded_and_never_interpreted_as_excerpts() {
        check_highlights("1,2-4,7", 7).unwrap();
        for spec in [
            "0",
            "1-0",
            "1-",
            "1--4",
            "2,,3",
            "2-1",
            "100001",
            "1-50001,1-50001",
        ] {
            assert!(check_highlights(spec, 100000).is_err(), "{spec}");
        }
    }
}
