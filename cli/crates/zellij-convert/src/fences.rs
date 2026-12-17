//! Keep quoted examples intact when a longer fence contains shorter fences.

use pulldown_cmark::{CodeBlockKind, Event, Parser, Tag};

/// Full source spans include fences nested in Markdown blockquotes and lists.
/// Indented blocks are excluded because MDX treats those as ordinary prose.
pub(crate) fn fenced_ranges(source: &str) -> Vec<std::ops::Range<usize>> {
    Parser::new(source)
        .into_offset_iter()
        .filter_map(|(event, range)| {
            matches!(
                event,
                Event::Start(Tag::CodeBlock(CodeBlockKind::Fenced(_)))
            )
            .then_some(range)
        })
        .collect()
}

/// Parser spans where a block directive is an example or literal markup.
/// A cursor consumes each span once, including on long pages of examples.
pub(crate) fn literal_positions(source: &str) -> impl FnMut(usize) -> bool + '_ {
    let mut spans = Parser::new(source)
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
    move |at| {
        while spans.peek().is_some_and(|span| span.end <= at) {
            spans.next();
        }
        spans.peek().is_some_and(|span| span.start <= at)
    }
}

#[derive(Default)]
pub(crate) struct Fence(Option<(char, usize)>);

impl Fence {
    /// Includes opening/closing lines. A closing fence must match the opening
    /// marker, be at least as long and have no trailing non-whitespace text.
    pub(crate) fn contains(&mut self, line: &str) -> bool {
        let trimmed = line.trim_start();
        let marker = trimmed.chars().next().unwrap_or(' ');
        let count = trimmed.chars().take_while(|c| *c == marker).count();
        if let Some((open, width)) = self.0 {
            if marker == open && count >= width && trimmed[count..].trim().is_empty() {
                self.0 = None;
            }
            return true;
        }
        if matches!(marker, '`' | '~') && count >= 3 {
            self.0 = Some((marker, count));
            return true;
        }
        false
    }
}
