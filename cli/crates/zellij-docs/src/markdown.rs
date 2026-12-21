use pulldown_cmark::{CodeBlockKind, Event, HeadingLevel, Options, Parser, Tag, TagEnd};
use serde_yaml_ng::Value;
use std::{collections::BTreeSet, sync::LazyLock};
use syntect::{highlighting::ThemeSet, parsing::SyntaxSet};
use zellij_core::{Error, Result};

#[derive(Debug)]
pub struct Heading {
    pub id: String,
    pub title: String,
    pub level: HeadingLevel,
}

pub struct Markdown {
    pub events: Vec<Event<'static>>,
    pub headings: Vec<Heading>,
    pub title: String,
    pub description: String,
    pub text: String,
    pub order: i64,
    pub has_h1: bool,
    pub literal_html: bool,
    pub has_math: bool,
    pub has_mindmap: bool,
    pub has_mermaid: bool,
}

pub fn escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

fn invalid(message: impl Into<String>) -> Error {
    Error::InvalidArgument(message.into())
}

fn frontmatter(source: &str) -> Result<(Value, String, usize)> {
    let source = source.trim_start_matches('\u{feff}').replace("\r\n", "\n");
    let Some(rest) = source.strip_prefix("---\n") else {
        return Ok((Value::Null, source, 0));
    };
    let mut offset = 0;
    for line in rest.split_inclusive('\n') {
        if matches!(line.trim_end_matches('\n'), "---" | "...") {
            let meta: Value = serde_yaml_ng::from_str(&rest[..offset])
                .map_err(|e| invalid(format!("invalid Markdown front matter: {e}")))?;
            if !meta.is_mapping() && !meta.is_null() {
                return Err(invalid("Markdown front matter must be a mapping"));
            }
            let start = offset + line.len();
            return Ok((
                meta,
                rest[start..].to_owned(),
                1 + rest[..start].lines().count(),
            ));
        }
        offset += line.len();
    }
    Err(invalid(
        "Markdown front matter has no closing --- delimiter",
    ))
}

fn metadata_string(meta: &Value, key: &str) -> Result<Option<String>> {
    match meta.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(s)) if !s.trim().is_empty() => Ok(Some(s.clone())),
        _ => Err(invalid(format!(
            "front matter {key} must be a nonempty string"
        ))),
    }
}

pub fn slug(text: &str) -> String {
    let mut out = String::new();
    for c in text.to_lowercase().chars() {
        if c.is_alphanumeric() || c == '_' || c == '-' {
            out.push(c);
        } else if c.is_whitespace() {
            out.push('-');
        }
    }
    if out.is_empty() {
        "section".into()
    } else {
        out
    }
}

pub(crate) fn plain(events: &[Event<'_>]) -> String {
    let mut text = String::new();
    for event in events {
        match event {
            Event::Text(s) | Event::Code(s) | Event::InlineMath(s) | Event::DisplayMath(s) => {
                text.push_str(s)
            }
            Event::SoftBreak | Event::HardBreak | Event::End(_) => text.push(' '),
            _ => {}
        }
    }
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn parse(source: &str, fallback: &str, math: bool, mermaid: bool) -> Result<Markdown> {
    parse_book(source, fallback, math, mermaid, false)
}

pub(crate) fn parse_book(
    source: &str,
    fallback: &str,
    math: bool,
    mermaid: bool,
    citations: bool,
) -> Result<Markdown> {
    let (meta, body, offset) = frontmatter(source)?;
    let mut options = Options::ENABLE_TABLES
        | Options::ENABLE_FOOTNOTES
        | Options::ENABLE_STRIKETHROUGH
        | Options::ENABLE_TASKLISTS
        | Options::ENABLE_HEADING_ATTRIBUTES
        | Options::ENABLE_GFM;
    options.set(Options::ENABLE_MATH, math);
    let body = crate::sections::reading_order(body, options, offset)?;
    // Existing explicit/reference links own their labels. Do not let a newly
    // recognized shortcut citation turn a valid outer link into literal text.
    let protected: Vec<_> = if citations {
        Parser::new_ext(&body, options)
            .into_offset_iter()
            .filter_map(|(e, r)| {
                matches!(e, Event::Start(Tag::Link { .. } | Tag::Image { .. })).then_some(r)
            })
            .collect()
    } else {
        vec![]
    };
    let callback = |link: pulldown_cmark::BrokenLink<'_>| {
        if citations
            && link.reference.starts_with('@')
            && !protected
                .iter()
                .any(|r| r.start <= link.span.start && link.span.end <= r.end)
        {
            Some((
                format!(
                    "{}{}{}",
                    crate::bibliography::SCHEME,
                    link.reference,
                    if body[link.span].contains(['\n', '\r']) {
                        "\n"
                    } else {
                        ""
                    }
                )
                .into(),
                "".into(),
            ))
        } else {
            None
        }
    };
    let mut events: Vec<_> = Parser::new_with_broken_link_callback(&body, options, Some(callback))
        .map(Event::into_static)
        .collect();
    if citations {
        crate::bibliography::validate_markup(&events)?;
    }
    let mut used = BTreeSet::new();
    for event in &events {
        if let Event::Start(Tag::FootnoteDefinition(id)) = event
            && (id.starts_with("_zel-") || !used.insert(id.to_string()))
        {
            return Err(invalid(format!("duplicate or reserved footnote ID {id:?}")));
        }
    }
    // Reserve explicit IDs before deriving any slugs, including IDs appearing later.
    for event in &events {
        if let Event::Start(Tag::Heading { id: Some(id), .. }) = event {
            if id.is_empty()
                || id.starts_with("_zel-")
                || id.chars().any(|c| c.is_whitespace() || c.is_control())
            {
                return Err(invalid(format!("invalid or reserved heading ID {id:?}")));
            }
            if !used.insert(id.to_string()) {
                return Err(invalid(format!("duplicate heading ID {id:?}")));
            }
        }
    }
    let mut headings = Vec::new();
    let mut first_h1 = None;
    let mut literal_html = false;
    let mut has_math = false;
    let mut has_mindmap = false;
    let mut has_mermaid = false;
    let mut image_depth = 0;
    for i in 0..events.len() {
        match &events[i] {
            Event::Start(Tag::CodeBlock(CodeBlockKind::Fenced(info))) => {
                has_mindmap |= info.split_whitespace().next() == Some("mindmap");
                has_mermaid |= mermaid && info.split_whitespace().next() == Some("mermaid");
            }
            Event::Start(Tag::Image { .. }) => image_depth += 1,
            Event::End(TagEnd::Image) => image_depth -= 1,
            Event::InlineMath(text) | Event::DisplayMath(text) => {
                if image_depth > 0 {
                    events[i] = Event::Text(text.clone());
                } else {
                    has_math = true;
                }
            }
            _ => {}
        }
        if let Event::Start(Tag::Heading { level, id, .. }) = &events[i] {
            let level = *level;
            let end = (i + 1..events.len())
                .find(|j| matches!(events[*j], Event::End(TagEnd::Heading(_))))
                .unwrap();
            let title = plain(&events[i + 1..end]);
            let id = if let Some(id) = id {
                id.to_string()
            } else {
                let base = slug(&title);
                let mut candidate = base.clone();
                let mut n = 0;
                while candidate.starts_with("_zel-") || !used.insert(candidate.clone()) {
                    n += 1;
                    candidate = format!("section-{n}");
                    if !base.starts_with("_zel-") {
                        candidate = format!("{base}-{n}");
                    }
                }
                candidate
            };
            if level == HeadingLevel::H1 && first_h1.is_none() {
                first_h1 = Some(title.clone());
            }
            events[i] = Event::Start(Tag::Heading {
                level,
                id: Some(id.clone().into()),
                classes: vec![],
                attrs: vec![],
            });
            headings.push(Heading { id, title, level });
        } else if let Event::Html(raw) | Event::InlineHtml(raw) = &events[i] {
            // Portable Markdown is data, not a second MDX/browser program. Raw
            // HTML is shown literally, and reported by the build command.
            literal_html = true;
            events[i] = Event::Text(raw.clone());
        }
    }
    let has_h1 = first_h1.is_some();
    let title = metadata_string(&meta, "title")?
        .or(first_h1)
        .unwrap_or_else(|| fallback.into());
    let description = metadata_string(&meta, "description")?.unwrap_or_default();
    let order = match meta.get("order") {
        None => 0,
        Some(v) => v
            .as_i64()
            .ok_or_else(|| invalid("front matter order must be an integer"))?,
    };
    Ok(Markdown {
        text: plain(&events),
        events,
        headings,
        title,
        description,
        order,
        has_h1,
        literal_html,
        has_math,
        has_mindmap,
        has_mermaid,
    })
}

pub fn highlight(
    events: Vec<Event<'static>>,
    mermaid: bool,
    book: Option<&crate::Publication>,
    page: &crate::Page,
) -> Result<Vec<Event<'static>>> {
    static SYNTAXES: LazyLock<SyntaxSet> = LazyLock::new(SyntaxSet::load_defaults_newlines);
    static THEMES: LazyLock<ThemeSet> = LazyLock::new(ThemeSet::load_defaults);
    let mut output = Vec::new();
    let mut iter = events.into_iter();
    let mut quotes = vec![];
    let mut equation = 0;
    let mut mindmap = 0;
    let mut diagram = 0;
    while let Some(event) = iter.next() {
        if let Some(book) = book
            && let Some(cite) = crate::bibliography::csl::token(&event, book)
        {
            output.push(Event::InlineHtml(
                crate::bibliography::csl::html(&cite.content, &crate::links::prefix(&page.output))
                    .into(),
            ));
        } else if let Event::FootnoteReference(id) = &event
            && let Some(n) = book
                .and_then(|b| crate::bibliography::csl::note_number(b, page.output.as_str(), id))
        {
            output.push(Event::InlineHtml(
                format!(
                    "<sup class=\"footnote-reference\"><a href=\"#{}\">{n}</a></sup>",
                    escape(&crate::links::encode(id))
                )
                .into(),
            ));
        } else if let Event::Start(Tag::FootnoteDefinition(id)) = &event
            && let Some(n) = book
                .and_then(|b| crate::bibliography::csl::note_number(b, page.output.as_str(), id))
        {
            output.push(Event::Html(format!("<div class=\"footnote-definition\" id=\"{}\"><sup class=\"footnote-definition-label\">{n}</sup>",escape(id)).into()));
        } else if matches!(&event, Event::End(TagEnd::FootnoteDefinition))
            && book.is_some_and(|b| b.bibliography.as_ref().is_some_and(|b| b.csl.is_some()))
        {
            output.push(Event::Html("</div>".into()));
        } else if let Event::Start(Tag::Link {
            ref id,
            ref dest_url,
            ref title,
            ..
        }) = event
            && book.is_some()
            && id.starts_with(crate::terms::USE_PREFIX)
        {
            output.push(Event::InlineHtml(
                format!(
                    "<a id=\"{}\" href=\"{}\" title=\"{}\">",
                    escape(id),
                    escape(dest_url),
                    escape(title)
                )
                .into(),
            ));
        } else if let Event::Start(Tag::BlockQuote(kind)) = event {
            let statement = if kind.is_none()
                && let Some(book) = book
                && let Some(h) = crate::statements::header(iter.as_slice())?
            {
                for _ in 0..h.consumed {
                    iter.next();
                }
                Some(book.statement(&h.id))
            } else {
                None
            };
            quotes.push(statement);
            if let Some(s) = statement {
                output.push(Event::Html(format!("<div class=\"zellij-statement {}\" id=\"{}\"><p class=\"zellij-statement-head\"><strong>{}</strong></p><div class=\"zellij-statement-body\">", s.class(), escape(&s.anchor), escape(&s.heading())).into()));
            } else {
                output.push(event);
            }
        } else if matches!(event, Event::End(TagEnd::BlockQuote(_))) {
            if let Some(Some(s)) = quotes.pop() {
                output.push(Event::Html(
                    format!(
                        "</div>{}</div>",
                        if s.kind.proof() {
                            "<p class=\"zellij-statement-qed\" aria-hidden=\"true\">∎</p>"
                        } else {
                            ""
                        }
                    )
                    .into(),
                ));
            } else {
                output.push(event);
            }
        } else if let Event::InlineMath(ref text) | Event::DisplayMath(ref text) = event {
            equation += 1;
            let block = matches!(event, Event::DisplayMath(_));
            let html = if let Some(book) = book
                && let crate::equations::Expression::Numbered { id, tex } =
                    crate::equations::expression(text, block)?
            {
                let eq = book.equation(&id);
                format!(
                    "<span class=\"zellij-equation\" id=\"{}\">{}<a class=\"zellij-equation-number\" href=\"#{}\" aria-label=\"Equation {}\">({})</a></span>",
                    escape(&eq.anchor),
                    crate::math::render(&tex, true, equation)?,
                    crate::links::encode(&eq.anchor),
                    eq.number,
                    eq.number
                )
            } else {
                crate::math::render(text, block, equation)?
            };
            output.push(Event::Html(html.into()));
        } else if let Event::Start(Tag::CodeBlock(kind)) = event {
            let language = match kind {
                CodeBlockKind::Fenced(s) => s.split_whitespace().next().unwrap_or("").to_owned(),
                _ => String::new(),
            };
            let mut code = String::new();
            for event in iter.by_ref() {
                match event {
                    Event::End(TagEnd::CodeBlock) => break,
                    Event::Text(s) => code.push_str(&s),
                    _ => {}
                }
            }
            if language == "mindmap" {
                mindmap += 1;
                output.push(Event::Html(crate::mindmap::render(&code, mindmap)?.into()));
                continue;
            }
            if mermaid && language == "mermaid" {
                diagram += 1;
                output.push(Event::Html(crate::mermaid::render(&code, diagram)?.into()));
                continue;
            }
            let syntax = SYNTAXES
                .find_syntax_by_token(&language)
                .unwrap_or_else(|| SYNTAXES.find_syntax_plain_text());
            let html = syntect::html::highlighted_html_for_string(
                &code,
                &SYNTAXES,
                syntax,
                &THEMES.themes["base16-ocean.dark"],
            )
            .map_err(|e| invalid(format!("syntax highlighting failed: {e}")))?;
            output.push(Event::Html(
                format!(
                    "<div class=\"code-block\" data-language=\"{}\">{html}</div>",
                    escape(&language)
                )
                .into(),
            ));
        } else {
            output.push(event);
        }
    }
    Ok(output)
}
