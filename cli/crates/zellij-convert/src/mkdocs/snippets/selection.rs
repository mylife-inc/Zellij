//! PyMdown accepts inclusive line ranges and named regions in source comments.
use super::invalid;
use regex::Regex;
use std::sync::LazyLock;
use zellij_core::Result;

static REGION: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)(;*)-+8<-+[ \t]+\[[ \t]*(start|end)[ \t]*:[ \t]*([a-z][a-z0-9_-]*)[ \t]*\]")
        .unwrap()
});

pub(super) fn marker(line: &str) -> Option<(bool, &str, Option<usize>)> {
    if !line.contains("8<-") {
        return None;
    }
    let m = REGION.captures(line)?;
    Some((
        m[2].eq_ignore_ascii_case("start"),
        m.get(3)?.as_str(),
        (!m[1].is_empty()).then_some(m.get(1)?.start()),
    ))
}

fn section<'a>(lines: &[&'a str], name: &str) -> Result<Vec<&'a str>> {
    let mut started = false;
    let mut result = Vec::new();
    for &line in lines {
        if let Some((start, tag, None)) = marker(line) {
            if tag == name {
                if start == started {
                    return Err(invalid(format!("unbalanced snippet section {name}")));
                }
                if !start {
                    return Ok(result);
                }
                started = true;
            }
        } else if started {
            result.push(line);
        }
    }
    Err(invalid(format!(
        "missing or unterminated snippet section {name}"
    )))
}

// Bounds are inclusive, one-based and may count backwards from the end.
// PyMdown's single start number means through EOF.
fn ranges<'a>(lines: &[&'a str], spec: &str) -> Result<Vec<&'a str>> {
    let error = || invalid("invalid or out-of-bounds snippet line range");
    let index = |number: &str, default: usize| -> Result<usize> {
        if number.is_empty() {
            return Ok(default);
        }
        let n = number.parse::<isize>().map_err(|_| error())?;
        let at = if n < 0 {
            lines.len().checked_sub(n.unsigned_abs())
        } else {
            (n as usize).checked_sub(1)
        };
        at.filter(|&at| at < lines.len()).ok_or_else(error)
    };
    let mut result = Vec::new();
    for span in spec.split(',') {
        if span.is_empty() {
            return Err(error());
        }
        let (a, b) = span.split_once(':').unwrap_or((span, ""));
        let start = index(a, 0)?;
        let end = index(b, lines.len().saturating_sub(1))?;
        if start > end {
            return Err(error());
        }
        let selected = lines.get(start..=end).ok_or_else(error)?;
        if result.len() + selected.len() > MAX_LINES {
            return Err(invalid("snippet selection exceeds one million lines"));
        }
        result.extend_from_slice(selected);
    }
    Ok(result)
}
const MAX_LINES: usize = 1_000_000;

pub(super) fn select<'a>(
    text: &'a str,
    spec: Option<&str>,
    dedent: bool,
    remaining: &mut usize,
) -> Result<Vec<&'a str>> {
    // A final line ending contributes an empty line to negative indices.
    let lines: Vec<_> = text
        .split('\n')
        .take(MAX_LINES + 1)
        .map(|s| s.strip_suffix('\r').unwrap_or(s))
        .collect();
    if lines.len() > MAX_LINES {
        return Err(invalid("snippet exceeds one million lines"));
    }
    let mut selected = match spec {
        None => lines,
        Some(s) if s.starts_with(|c: char| c.is_ascii_alphabetic()) => section(&lines, s)?,
        Some(s) => ranges(&lines, s)?,
    };
    // Repeated ranges can multiply the work before any text reaches emit(),
    // including whitespace removed by dedent and nested directives.
    for line in &selected {
        *remaining = remaining
            .checked_sub(line.len() + 1)
            .ok_or_else(|| invalid("selected snippets exceed 64 MiB"))?;
    }
    if dedent && spec.is_some() {
        let mut common: Option<&str> = None;
        for line in &selected {
            let content = line.trim_start_matches([' ', '\t']);
            if content.is_empty() {
                continue;
            }
            let prefix = &line[..line.len() - content.len()];
            common = Some(match common {
                None => prefix,
                Some(old) => {
                    &prefix[..old
                        .bytes()
                        .zip(prefix.bytes())
                        .take_while(|(a, b)| a == b)
                        .count()]
                }
            });
            if common == Some("") {
                break;
            }
        }
        let width = common.unwrap_or_default().len();
        for line in &mut selected {
            *line = if line.trim_matches([' ', '\t']).is_empty() {
                ""
            } else {
                &line[width..]
            };
        }
    }
    Ok(selected)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn overlapping_ranges_count_before_removing_whitespace() {
        let mut remaining = 10;
        assert!(select("    a", Some("1:1,1:1"), true, &mut remaining).is_err());
        let mut remaining = 12;
        assert_eq!(
            select("    a", Some("1:1,1:1"), true, &mut remaining).unwrap(),
            ["a", "a"]
        );
        assert_eq!(remaining, 0);
    }
}
