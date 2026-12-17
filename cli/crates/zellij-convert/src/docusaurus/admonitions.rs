//! Translate Docusaurus admonitions on selected pages before link rewriting.
//! Only fixed Zellij component names and inert attribute values are emitted.
use std::{collections::BTreeSet, sync::LazyLock};

use camino::Utf8Path;
use pulldown_cmark::{Event, Parser, Tag};
use regex::Regex;
use zellij_core::{Error, Result};

use crate::{Unmapped, frontmatter};

#[derive(Default)]
struct Report {
    converted: bool,
    classes: bool,
    rich_titles: bool,
    unsupported: bool,
}

struct Frame {
    width: usize,
    line: usize,
    converted: bool,
}

fn escape_attribute(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('"', "&quot;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('{', "&#123;")
        .replace('}', "&#125;")
}

// The classic theme still recognizes four legacy aliases.
fn component(kind: &str) -> Option<(&'static str, &'static str)> {
    Some(match kind {
        "info" => ("info", "Info"),
        "note" => ("info", ""),
        "warning" => ("warning", ""),
        "danger" => ("danger", ""),
        "tip" => ("tip", ""),
        "secondary" => ("info", "Secondary"),
        "important" => ("info", "Important"),
        "success" => ("tip", "Success"),
        "caution" => ("warning", "Caution"),
        _ => return None,
    })
}

fn open(
    (ty, default_title): (&str, &str),
    options: &str,
    ids: &mut BTreeSet<String>,
    report: &mut Report,
    output: &mut String,
) -> std::result::Result<(), &'static str> {
    let mut label = options.trim();
    if label.ends_with('}')
        && let Some((prefix, attrs)) = label.rsplit_once('{')
    {
        let mut has_id = false;
        for attr in attrs[..attrs.len() - 1].split_whitespace() {
            if attr.starts_with('.')
                && attr.len() > 1
                && attr[1..]
                    .chars()
                    .all(|c| c.is_alphanumeric() || "_-".contains(c))
            {
                report.classes = true;
            } else if let Some(id) = attr.strip_prefix('#') {
                if has_id
                    || id.is_empty()
                    || !id
                        .chars()
                        .all(|c| c.is_alphanumeric() || "_.:-".contains(c))
                {
                    return Err("invalid id");
                }
                if !ids.insert(id.into()) {
                    return Err("duplicate id");
                }
                output.push_str(&format!("\n<div id=\"{id}\" />\n"));
                has_id = true;
            } else {
                return Err("unsupported attributes, use only #id and .class names");
            }
        }
        label = prefix.trim();
    }
    if let Some(rest) = label.strip_prefix('[') {
        label = rest.strip_suffix(']').ok_or("unclosed title")?.trim();
    } else if !label.is_empty() && !options.starts_with(char::is_whitespace) {
        return Err("invalid title or attributes");
    }
    // A Callout title is plain text. Retain Markdown links, emphasis and
    // inline code as the first paragraph rather than a literal attribute.
    let rich = Parser::new(label).any(|event| {
        matches!(
            event,
            Event::Start(Tag::Emphasis | Tag::Strong | Tag::Link { .. } | Tag::Image { .. })
                | Event::Code(_)
        )
    }) || label.contains("~~");
    let title = if label.is_empty() || rich {
        default_title
    } else {
        label
    };
    output.push_str(&format!("\n<Callout type=\"{ty}\""));
    if !title.is_empty() {
        output.push_str(&format!(" title=\"{}\"", escape_attribute(title)));
    }
    output.push_str(">\n\n");
    if rich {
        report.rich_titles = true;
        output.push_str(label);
        output.push_str("\n\n");
    }
    report.converted = true;
    Ok(())
}

pub(super) fn convert(
    source: &Utf8Path,
    raw: &mut String,
    unmapped: &mut Vec<Unmapped>,
) -> Result<()> {
    static OPENER: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^([a-zA-Z][\w-]*)(.*)$").unwrap());
    if !raw.contains(":::") {
        return Ok(());
    }
    let body = frontmatter::parse(raw, source)?.body;
    let prefix = &raw[..raw.len() - body.len()];
    let first = prefix.bytes().filter(|b| *b == b'\n').count() + 1;
    let mut output = prefix.to_string();
    let mut report = Report::default();
    let mut stack: Vec<Frame> = Vec::new();
    let mut literal = crate::fences::literal_positions(body);
    let mut ids = crate::headings::explicit_ids(body);
    let mut offset = 0;
    for (i, line) in body.split_inclusive('\n').enumerate() {
        let trimmed = line.trim_start_matches(' ');
        let indent = line.len() - trimmed.len();
        let at = offset + indent;
        offset += line.len();
        let width = trimmed.bytes().take_while(|b| *b == b':').count();
        if literal(at) {
            output.push_str(line);
            continue;
        }
        if width < 3 || indent > 3 {
            if trimmed
                .trim_start_matches(['>', ' ', '\t', '+', '-', '*'])
                .starts_with(":::")
            {
                report.unsupported = true;
            }
            output.push_str(line);
            continue;
        }
        let error = |reason: &str| {
            Error::InvalidArgument(format!(
                "{source}:{}: Docusaurus admonition: {reason}",
                first + i
            ))
        };
        let rest = trimmed[width..].trim_end();
        if rest.is_empty() {
            if let Some(frame) = stack.last().filter(|frame| frame.width == width) {
                let converted = frame.converted;
                stack.pop();
                if converted {
                    output.push_str("\n</Callout>\n\n");
                } else {
                    output.push_str(line);
                }
            } else if stack.iter().any(|frame| frame.converted) {
                return Err(error(
                    "closing colon count does not match the innermost opener",
                ));
            } else {
                report.unsupported = true;
                output.push_str(line);
            }
            continue;
        }
        let Some(parts) = OPENER.captures(rest) else {
            report.unsupported = true;
            output.push_str(line);
            continue;
        };
        let mapped =
            component(&parts[1]).filter(|_| stack.last().is_none_or(|frame| frame.converted));
        if stack.len() >= 32 {
            return Err(error("nesting exceeds 32 levels"));
        }
        if stack
            .last()
            .is_some_and(|frame| frame.converted && width >= frame.width)
        {
            return Err(error("use more colons for the outer container"));
        }
        stack.push(Frame {
            width,
            line: first + i,
            converted: mapped.is_some(),
        });
        if let Some(component) = mapped {
            open(component, &parts[2], &mut ids, &mut report, &mut output).map_err(error)?;
        } else {
            report.unsupported = true;
            output.push_str(line);
        }
    }
    if let Some(frame) = stack.iter().rev().find(|frame| frame.converted) {
        return Err(Error::InvalidArgument(format!(
            "{source}:{}: unclosed Docusaurus admonition",
            frame.line
        )));
    }
    drop(literal);
    if report.converted {
        *raw = output;
        let mut reason = String::from("Docusaurus admonitions use Zellij Callout styling.");
        if report.classes {
            reason.push_str(" Custom CSS classes require manual migration.");
        }
        if report.rich_titles {
            reason.push_str(" Formatted titles are the first paragraph inside the callout.");
        }
        unmapped.push(Unmapped {
            source: source.to_owned(),
            reason,
        });
    }
    if report.unsupported {
        unmapped.push(Unmapped{source:source.to_owned(),reason:"An unsupported Docusaurus container remains in the source. Review custom types and nested list or quote syntax.".into()});
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn standard_and_legacy_default_titles() {
        for (name, kind, title) in [
            ("info", "info", "Info"),
            ("note", "info", ""),
            ("tip", "tip", ""),
            ("warning", "warning", ""),
            ("danger", "danger", ""),
            ("caution", "warning", "Caution"),
            ("secondary", "info", "Secondary"),
            ("success", "tip", "Success"),
            ("important", "info", "Important"),
        ] {
            let mut raw = format!("# Hello\r\n\r\n:::{name}\r\nText.\r\n:::\r\n");
            convert(Utf8Path::new("page.md"), &mut raw, &mut Vec::new()).unwrap();
            assert!(raw.contains(&format!("<Callout type=\"{kind}\"")), "{raw}");
            assert!(
                title.is_empty() || raw.contains(&format!("title=\"{title}\"")),
                "{raw}"
            );
        }
    }

    #[test]
    fn protected_examples_and_duplicate_heading_anchors() {
        let mut raw = "~~~md\n:::note\n:::\n~~~\n\n<!--\n:::tip\n:::\n-->\n".to_owned();
        let saved = raw.clone();
        let mut issues = Vec::new();
        let path = Utf8Path::new("page.md");
        convert(path, &mut raw, &mut issues).unwrap();
        assert_eq!(raw, saved);
        assert!(issues.is_empty());
        let mut clash =
            "---\ntitle: Title\n---\n:::tip{#anchor}\nTip.\n:::\n\n## Here {#anchor}\n".to_owned();
        let error = convert(path, &mut clash, &mut issues)
            .unwrap_err()
            .to_string();
        assert!(
            error.contains("page.md:4:") && error.contains("duplicate"),
            "{error}"
        );
    }

    #[test]
    fn deeply_nested_admonitions_stop_with_a_source_line() {
        let mut raw = (3..=35)
            .rev()
            .map(|width| format!("{}tip\n", ":".repeat(width)))
            .collect::<String>();
        let error = convert(Utf8Path::new("page.md"), &mut raw, &mut Vec::new())
            .unwrap_err()
            .to_string();
        assert!(
            error.contains("page.md:33:") && error.contains("32 levels"),
            "{error}"
        );
    }
}
