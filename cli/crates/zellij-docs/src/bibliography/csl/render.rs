//! One inert formatting tree, shared by portable HTML, HAST, search and TeX.
use super::*;
use hayagriva::citationberg::{
    Display, FontStyle, FontVariant, FontWeight, TextDecoration, VerticalAlign,
};
use hayagriva::{ElemChild, ElemChildren, ElemMeta, Formatting};
use serde_json::{Value, json};

#[derive(Clone, Debug, Serialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum Node {
    Text {
        value: String,
        classes: Vec<&'static str>,
    },
    Group {
        display: Option<&'static str>,
        href: Option<String>,
        children: Vec<Node>,
    },
}
fn classes(f: Formatting) -> Vec<&'static str> {
    let mut c = vec!["zellij-csl-text"];
    if f.font_style == FontStyle::Italic {
        c.push("csl-italic");
    }
    match f.font_weight {
        FontWeight::Bold => c.push("csl-bold"),
        FontWeight::Light => c.push("csl-light"),
        _ => {}
    }
    if f.font_variant == FontVariant::SmallCaps {
        c.push("csl-small-caps");
    }
    if f.text_decoration == TextDecoration::Underline {
        c.push("csl-underline");
    }
    match f.vertical_align {
        VerticalAlign::Sup => c.push("csl-sup"),
        VerticalAlign::Sub => c.push("csl-sub"),
        _ => {}
    }
    c
}
pub(super) fn convert(
    children: &ElemChildren,
    ids: &[String],
    links: bool,
    budget: &mut usize,
) -> Result<Vec<Node>> {
    fn walk(
        children: &ElemChildren,
        ids: &[String],
        links: bool,
        budget: &mut usize,
        depth: usize,
        href: Option<String>,
    ) -> Result<Vec<Node>> {
        if depth > 96 {
            return Err(invalid("formatted CSL output exceeds 96 levels"));
        }
        let mut out = vec![];
        for child in &children.0 {
            *budget = budget
                .checked_sub(128)
                .ok_or_else(|| invalid("formatted CSL output exceeds 16 MiB budget"))?;
            let node = match child {
                ElemChild::Text(t) => {
                    *budget = budget
                        .checked_sub(t.text.len())
                        .ok_or_else(|| invalid("formatted CSL output exceeds 16 MiB budget"))?;
                    let node = Node::Text {
                        value: t.text.clone(),
                        classes: classes(t.formatting),
                    };
                    if href.is_some() {
                        Node::Group {
                            display: None,
                            href: href.clone(),
                            children: vec![node],
                        }
                    } else {
                        node
                    }
                }
                ElemChild::Markup(value) => {
                    *budget = budget
                        .checked_sub(value.len())
                        .ok_or_else(|| invalid("formatted CSL output exceeds 16 MiB budget"))?;
                    let node = Node::Text {
                        value: value.clone(),
                        classes: classes(Formatting::default()),
                    };
                    if href.is_some() {
                        Node::Group {
                            display: None,
                            href: href.clone(),
                            children: vec![node],
                        }
                    } else {
                        node
                    }
                }
                ElemChild::Link { text, url } => {
                    let parsed = url::Url::parse(url)
                        .map_err(|_| invalid("CSL produced an invalid source URL"))?;
                    if !matches!(parsed.scheme(), "http" | "https")
                        || parsed.host_str().is_none()
                        || !parsed.username().is_empty()
                        || parsed.password().is_some()
                        || url.contains('\\')
                        || url.chars().any(char::is_control)
                    {
                        return Err(invalid(
                            "CSL source links must be HTTP(S) addresses without credentials",
                        ));
                    }
                    *budget = budget
                        .checked_sub(text.text.len() + url.len())
                        .ok_or_else(|| invalid("formatted CSL output exceeds 16 MiB budget"))?;
                    Node::Group {
                        display: None,
                        href: Some(parsed.to_string()),
                        children: vec![Node::Text {
                            value: text.text.clone(),
                            classes: classes(text.formatting),
                        }],
                    }
                }
                ElemChild::Transparent { .. } => {
                    return Err(invalid("unresolved transparent CSL locator output"));
                }
                ElemChild::Elem(e) => {
                    let href = if links {
                        if let Some(ElemMeta::Entry(i)) = e.meta {
                            Some(format!(
                                "bibliography.html#_zel-bib-{}",
                                crate::links::encode(
                                    ids.get(i)
                                        .ok_or_else(|| invalid("invalid CSL citation identity"))?
                                )
                            ))
                        } else {
                            href.clone()
                        }
                    } else {
                        None
                    };
                    let display = e.display.map(|d| match d {
                        Display::Block => "csl-block",
                        Display::Indent => "csl-indent",
                        Display::LeftMargin => "csl-left-margin",
                        Display::RightInline => "csl-right-inline",
                    });
                    Node::Group {
                        display,
                        href: None,
                        children: walk(&e.children, ids, links, budget, depth + 1, href)?,
                    }
                }
            };
            out.push(node);
        }
        Ok(out)
    }
    walk(children, ids, links, budget, 0, None)
}
pub fn plain(nodes: &[Node]) -> String {
    let mut out = String::new();
    for n in nodes {
        match n {
            Node::Text { value, .. } => out.push_str(value),
            Node::Group {
                display, children, ..
            } => {
                if display.is_some() {
                    out.push(' ');
                }
                out.push_str(&plain(children));
                if display.is_some() {
                    out.push(' ');
                }
            }
        }
    }
    out
}
pub fn html(nodes: &[Node], prefix: &str) -> String {
    let esc = crate::markdown::escape;
    nodes
        .iter()
        .map(|n| match n {
            Node::Text { value, classes } => format!(
                "<span class=\"{}\">{}</span>",
                classes.join(" "),
                esc(value)
            ),
            Node::Group {
                display,
                href,
                children,
            } => {
                let content = html(children, prefix);
                if let Some(href) = href {
                    let href = if href.starts_with("bibliography.html#") {
                        format!("{prefix}{href}")
                    } else {
                        href.clone()
                    };
                    format!("<a href=\"{}\">{content}</a>", esc(&href))
                } else if let Some(display) = display {
                    format!("<span class=\"{display}\">{content}</span>")
                } else {
                    content
                }
            }
        })
        .collect()
}
pub fn tree(nodes: &[Node]) -> Vec<Value> {
    fn el(tag: &str, props: Value, children: Vec<Value>) -> Value {
        json!({"type":"element","tagName":tag,"properties":props,"children":children})
    }
    nodes.iter().flat_map(|n|match n {
        Node::Text{value,classes}=>vec![el("span",json!({"className":classes}),vec![json!({"type":"text","value":value})])],
        Node::Group{display,href,children}=>{
            let children=tree(children);
            if let Some(href)=href {vec![el("a",json!({"href":if href.starts_with("bibliography.html#"){format!("/{href}")}else{href.clone()}}),children)]}
            else if let Some(display)=display {vec![el("span",json!({"className":[display]}),children)]}else{children}
        }
    }).collect()
}
pub fn latex(
    nodes: &[Node],
    bib_page: Option<usize>,
    tex: fn(&str) -> String,
    label: fn(usize, &str) -> String,
) -> String {
    nodes
        .iter()
        .map(|n| match n {
            Node::Text { value, classes } => {
                let mut s = crate::pdf::link_text(value);
                for (class, cmd) in [
                    ("csl-italic", "textit"),
                    ("csl-oblique", "textsl"),
                    ("csl-small-caps", "textsc"),
                    ("csl-bold", "textbf"),
                    ("csl-underline", "underline"),
                    ("csl-sup", "textsuperscript"),
                    ("csl-sub", "textsubscript"),
                ] {
                    if classes.contains(&class) {
                        s = format!("\\{cmd}{{{s}}}");
                    }
                }
                if classes.contains(&"csl-light") {
                    // Retain the requested series. If the chosen family has no
                    // light face, PDF finalization rejects its substitution.
                    s = format!("{{\\fontseries{{l}}\\selectfont{{}}{s}}}");
                }
                // Terminate the control word explicitly: TeX otherwise consumes a
                // whitespace-only leaf (for example the gap after a locator label).
                format!("{{\\normalfont{{}}{s}}}")
            }
            Node::Group {
                display,
                href,
                children,
            } => {
                let mut s = latex(children, bib_page, tex, label);
                if let Some(href) = href {
                    if let Some(anchor) = href.strip_prefix("bibliography.html#") {
                        if let Some(page) = bib_page {
                            s = format!(
                                "\\hyperlink{{{}}}{{{s}}}",
                                label(
                                    page,
                                    &crate::links::decode(anchor).unwrap_or_else(|| anchor.into())
                                )
                            );
                        }
                    } else {
                        s = format!("\\href{{{}}}{{{s}}}", tex(href));
                    }
                }
                match display {
                    Some("csl-block") => format!("\\par\\noindent {s}\\par\n"),
                    Some("csl-indent") => format!("\\par{{\\leftskip=2em\\noindent {s}\\par}}\n"),
                    Some("csl-left-margin") => format!("\\makebox[2em][l]{{{s}}}"),
                    _ => s,
                }
            }
        })
        .collect()
}
