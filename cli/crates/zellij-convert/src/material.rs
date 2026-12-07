//! Material for MkDocs syntax, rewritten into plain Markdown.
//!
//! MkDocs Material adds constructs that are not Markdown and that MDX has no
//! idea about: admonitions (`!!! note`), content tabs (`=== "Title"`) and
//! attribute lists (`[text](url){ .md-button }`). A converter that leaves them
//! alone produces pages that build and are wrong — the marker prints as literal
//! text in the middle of a sentence, and a reader sees `!!! important "How to
//! read the levels"` where the source had a callout.
//!
//! Nothing here is a perfect translation; these are Material features and Zellij
//! is not Material. They become the closest plain-Markdown equivalent, which
//! retains reading order and nested Markdown. Theme styling and tab/collapse
//! interactions are reported for manual review by the shared emitter.

use zellij_core::{Error, Result};

const MAX_DEPTH: usize = 32;

/// Only ASCII indentation belongs to Markdown block structure. Tabs advance to
/// the next four-column stop, including when a line mixes spaces and tabs.
fn indent_of(line: &str) -> usize {
    let mut column = 0;
    for byte in line.bytes() {
        match byte {
            b' ' => column += 1,
            b'\t' => column += 4 - column % 4,
            _ => break,
        }
    }
    column
}

/// Remove one container's indentation, retaining any extra list/code indent.
fn dedent(line: &str, columns: usize) -> String {
    let mut column = 0;
    let mut end = 0;
    for (index, byte) in line.bytes().enumerate() {
        if column >= columns {
            break;
        }
        column += if byte == b'\t' { 4 - column % 4 } else { 1 };
        end = index + 1;
    }
    " ".repeat(column.saturating_sub(columns)) + &line[end..]
}

/// The supported line-oriented Material openers. Requiring a complete quoted
/// title avoids silently discarding trailing source text or matching setext.
fn opener(line: &str) -> Option<(String, usize)> {
    let indent = indent_of(line);
    let rest = line.trim_start_matches([' ', '\t']);
    let (tab, collapsible, remainder) = if let Some(r) = rest.strip_prefix("!!!") {
        (false, false, r)
    } else if let Some(r) = rest
        .strip_prefix("???+")
        .or_else(|| rest.strip_prefix("???"))
    {
        (false, true, r)
    } else {
        (true, false, rest.strip_prefix("===")?)
    };
    if !remainder.starts_with([' ', '\t']) {
        return None;
    }
    let remainder = remainder.trim();
    if tab {
        let title = remainder.strip_prefix('"')?.strip_suffix('"')?;
        return Some((title.to_owned(), indent));
    }
    let (classes, title) = if let Some(quote) = remainder.find('"') {
        (
            &remainder[..quote],
            Some(remainder[quote..].strip_prefix('"')?.strip_suffix('"')?),
        )
    } else {
        (remainder, None)
    };
    let mut classes = classes.split_whitespace();
    let kind = classes.next()?;
    if !std::iter::once(kind).chain(classes).all(|class| {
        class
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
    }) {
        return None;
    }
    let label = match title {
        Some("") if !collapsible => String::new(),
        Some(title) if !title.is_empty() => format!("{} — {title}", capitalise(kind)),
        _ => capitalise(kind),
    };
    Some((label, indent))
}

fn capitalise(word: &str) -> String {
    let mut chars = word.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
        None => String::new(),
    }
}

/// Strips a trailing attribute list: `[text](url){ .md-button }`.
///
/// Material uses these to style links as buttons. They are not Markdown, so the
/// braces survived into the page — and `make_mdx_safe` then escaped them, which
/// printed `\{ .md-button \}` after every call to action.
fn strip_attr_lists(line: &str) -> String {
    let mut out = String::with_capacity(line.len());
    let mut rest = line;
    while let Some(at) = rest.find('{') {
        let Some(close) = rest[at..].find('}') else {
            break;
        };
        let inside = &rest[at + 1..at + close];
        // Only an attribute list: classes, ids and key=value, nothing else.
        let attrs = !inside.is_empty()
            && inside.split_whitespace().all(|token| {
                token.starts_with('.') || token.starts_with('#') || token.contains('=')
            });
        if attrs && (rest[..at].ends_with(')') || rest[..at].ends_with("} ")) {
            out.push_str(rest[..at].trim_end());
            rest = &rest[at + close + 1..];
        } else {
            out.push_str(&rest[..=at]);
            rest = &rest[at + 1..];
        }
    }
    out.push_str(rest);
    out
}

pub(crate) struct Normalized {
    pub markdown: String,
    pub simplified_blocks: bool,
}

/// Rewrites Material's own syntax into Markdown every renderer understands.
/// A bounded recursive descent removes exactly one four-column container at a
/// time. Reparse fences after dedenting: Markdown cannot recognize code hidden
/// under an extension's indentation before its containing block is understood.
pub fn demote_material(source: &str) -> Result<String> {
    Ok(normalize(source)?.markdown)
}

pub(crate) fn normalize(source: &str) -> Result<Normalized> {
    normalize_at(source, 1)
}

pub(crate) fn normalize_at(source: &str, first_line: usize) -> Result<Normalized> {
    let mut simplified_blocks = false;
    let markdown = normalize_level(source, 0, first_line, &mut simplified_blocks)?;
    Ok(Normalized {
        markdown,
        simplified_blocks,
    })
}

fn normalize_level(
    source: &str,
    depth: usize,
    first_line: usize,
    simplified: &mut bool,
) -> Result<String> {
    let mut out = String::with_capacity(source.len());
    let mut fence = crate::fences::Fence::default();
    let mut fenced = crate::fences::fenced_ranges(source).into_iter().peekable();
    let mut offset = 0;
    let lines: Vec<_> = source
        .split_inclusive('\n')
        .map(|chunk| {
            let start = offset;
            offset += chunk.len();
            let line = chunk.strip_suffix('\n').unwrap_or(chunk);
            (line.strip_suffix('\r').unwrap_or(line), start, offset)
        })
        .collect();
    let mut i = 0;
    while i < lines.len() {
        let (line, start, end) = lines[i];
        while fenced.peek().is_some_and(|range| range.end <= start) {
            fenced.next();
        }
        let parsed_code = fenced.peek().is_some_and(|range| range.start < end);
        if parsed_code || fence.contains(line) {
            out.push_str(line);
            out.push('\n');
            i += 1;
            continue;
        }
        if let Some((label, indent)) = opener(line) {
            if depth >= MAX_DEPTH {
                return Err(Error::InvalidArgument(format!(
                    "Material blocks exceed the {MAX_DEPTH}-level nesting limit at line {}",
                    first_line + i
                )));
            }
            *simplified = true;
            let mut body = String::new();
            let mut next = i + 1;
            while next < lines.len() {
                let body_line = lines[next].0;
                if indent_of(body_line) >= indent + 4 {
                    body.push_str(&dedent(body_line, indent + 4));
                    body.push('\n');
                } else if body_line.trim().is_empty() {
                    body.push('\n');
                } else {
                    break;
                }
                next += 1;
            }
            let body = normalize_level(&body, depth + 1, first_line + i + 1, simplified)?;
            let prefix = " ".repeat(indent) + ">";
            if !out.is_empty() && !out.ends_with("\n\n") {
                out.push('\n');
            }
            if !label.is_empty() {
                out.push_str(&format!("{prefix} **{label}**\n{prefix}\n"));
            } else if body.trim().is_empty() {
                out.push_str(&format!("{prefix}\n"));
            }
            for body_line in body.trim_start_matches('\n').lines() {
                out.push_str(&prefix);
                if !body_line.is_empty() {
                    out.push(' ');
                    out.push_str(body_line);
                }
                out.push('\n');
            }
            // An unquoted blank line separates adjacent sibling callouts/tabs.
            out.push('\n');
            i = next;
            continue;
        }
        out.push_str(&strip_attr_lists(line));
        out.push('\n');
        i += 1;
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn demote_material(source: &str) -> String {
        super::demote_material(source).unwrap()
    }

    /// `!!! note` printed as literal text mid-paragraph. The page built, and
    /// read as though someone had pasted the markup by accident.
    #[test]
    fn an_admonition_becomes_a_blockquote() {
        let out = demote_material("!!! note\n    Stays true during migration.\n\nAfter.\n");
        assert!(out.contains("> **Note**"), "{out}");
        assert!(out.contains("> Stays true during migration."), "{out}");
        assert!(out.contains("After."), "{out}");
        assert!(!out.contains("!!!"), "{out}");
    }

    #[test]
    fn an_admonition_keeps_its_title() {
        let out =
            demote_material("!!! important \"How to read the levels\"\n    L0 is the estate.\n");
        assert!(
            out.contains("> **Important — How to read the levels**"),
            "{out}"
        );
    }

    #[test]
    fn a_content_tab_becomes_a_labelled_block() {
        let out = demote_material("=== \"Azure\"\n    Use Container Apps.\n");
        assert!(out.contains("> **Azure**"), "{out}");
        assert!(out.contains("> Use Container Apps."), "{out}");
    }

    /// `===` under a line is a setext heading, not a tab.
    #[test]
    fn a_setext_heading_underline_is_left_alone() {
        let out = demote_material("Title\n=====\n\ntext\n");
        assert!(out.contains("====="), "{out}");
    }

    #[test]
    fn an_attribute_list_after_a_link_is_dropped() {
        let out = demote_material("[Open the deck](deck.pptx){ .md-button .md-button--primary }\n");
        assert_eq!(out.trim(), "[Open the deck](deck.pptx)");
    }

    /// A brace that is prose, or code, must survive.
    #[test]
    fn a_brace_that_is_not_an_attribute_list_survives() {
        let out = demote_material("set {timeout} to 30\n");
        assert!(out.contains("{timeout}"), "{out}");
    }

    #[test]
    fn fenced_code_is_untouched() {
        let out = demote_material("```\n!!! note\n=== \"x\"\n```\n");
        assert!(out.contains("!!! note"), "{out}");
        assert!(out.contains("=== \"x\""), "{out}");
    }

    #[test]
    fn inner_fences_do_not_expose_literal_material_or_heading_syntax() {
        for source in [
            "````md\n```\n!!! note\n## Example {#example}\n````\n",
            "~~~md\n```\n=== \"Example\"\n~~~\n",
        ] {
            assert_eq!(demote_material(source), source);
        }
    }

    #[test]
    fn quoted_fenced_examples_keep_literal_attributes_and_material_markers() {
        let source =
            "> ```md\n> [Button](target){ .md-button }\n> !!! note\n> === \"Example\"\n> ```\n";
        assert_eq!(demote_material(source), source);
        assert_eq!(crate::mdx::make_mdx_safe(&demote_material(source)), source);
    }
    #[test]
    fn nested_material_keeps_list_depth_and_literal_code() {
        let source = "!!! note \"Outer\"\n\n    1. Parent\n        - Child\n\n    !!! warning \"Inner\"\n\n        ```text\n        run {value} < input\n        [Button](target){ .md-button }\n        !!! literal\n        ```\n\nAfter.\n";
        let out = demote_material(source);
        assert!(out.contains(">     - Child"), "{out}");
        assert!(out.contains("> > **Warning — Inner**"), "{out}");
        assert!(out.contains("> > [Button](target){ .md-button }"), "{out}");
        assert!(out.ends_with("\nAfter.\n"), "{out}");
    }
    #[test]
    fn tabs_details_empty_titles_and_siblings_keep_content() {
        let out = demote_material(
            "=== \"Choice\"\n\n    ??? note \"Hidden\"\n        One.\n\n    ???+ tip\n        Two.\n\n!!! note \"\"\n\n    Titleless.\n\n!!! note\n    Sibling.\n",
        );
        assert!(
            out.contains("> > **Note — Hidden**\n> >\n> > One."),
            "{out}"
        );
        assert!(out.contains("> > **Tip**\n> >\n> > Two."), "{out}");
        assert!(out.contains("\n\n> Titleless.\n>\n\n> **Note**"), "{out}");
        assert_eq!(out.matches("**Note**").count(), 1);
        assert!(!out.contains("???") && !out.contains("==="));
    }

    #[test]
    fn exact_indentation_crlf_and_missing_final_newline_are_preserved() {
        let out = demote_material("!!! note\r\n \t- Parent\r\n\t\t- Child\r\n\r\nAfter");
        assert!(out.contains("> - Parent\n> \t- Child\n"), "{out}");
        assert!(out.ends_with("\nAfter\n"), "{out}");
        assert!(!out.contains('\r'));
    }

    #[test]
    fn an_unclosed_nested_fence_stops_at_its_container_boundary() {
        let out = demote_material(
            "!!! note\n\n    > ```text\n    > run {x} < input\n\n    Ordinary {value} <limit>\n\nAfter {outside} <limit>\n",
        );
        let safe = crate::mdx::make_mdx_safe(&out);
        assert!(safe.contains("> > run {x} < input"), "{safe}");
        assert!(safe.contains(r"Ordinary \{value\} &lt;limit>"), "{safe}");
        assert!(safe.contains(r"After \{outside\} &lt;limit>"), "{safe}");
    }

    #[test]
    fn source_examples_do_not_trigger_material_diagnostics() {
        for source in [
            "```md\n!!! note\n??? tip\n```\n",
            "> ```md\n> === \"Example\"\n> ```\n",
        ] {
            let converted = normalize(source).unwrap();
            assert_eq!(converted.markdown, source);
            assert!(!converted.simplified_blocks);
        }
        assert!(normalize("!!! note\n    Body\n").unwrap().simplified_blocks);
    }

    #[test]
    fn excessive_nesting_is_rejected_without_truncation() {
        let nested = |count| {
            let mut source = String::new();
            for depth in 0..count {
                source.push_str(&format!("{}!!! note\n", "    ".repeat(depth)));
            }
            source.push_str(&format!("{}Deep content.\n", "    ".repeat(count)));
            source
        };
        assert!(
            super::demote_material(&nested(MAX_DEPTH))
                .unwrap()
                .contains("Deep content.")
        );
        let error = super::demote_material(&nested(MAX_DEPTH + 1))
            .unwrap_err()
            .to_string();
        assert!(
            error.contains("32-level nesting limit at line 33"),
            "{error}"
        );
    }

    #[test]
    fn prose_and_incomplete_openers_are_not_truncated() {
        for source in [
            "Title\n=====\n",
            "!!!not-a-block\n",
            "=== \"Title\" remaining prose\n",
            "!!! note \"Title\" remaining prose\n",
        ] {
            assert_eq!(demote_material(source), source);
        }
    }
    #[test]
    fn whitespace_in_nested_code_is_not_trimmed() {
        let source = "!!! note\n\n    ```text\n    command\n      \n\n";
        let out = demote_material(source);
        assert!(out.contains("> command\n>   \n>\n"), "{out:?}");
    }
}
