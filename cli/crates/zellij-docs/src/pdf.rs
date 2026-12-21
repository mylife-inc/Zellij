//! A bounded Markdown-to-LaTeX adapter. Authored HTML/TeX is never a template.
//! The caller executes the optional toolchain; compilation itself stays native.
use crate::{BuildOptions, BuildReport, Diagnostics, Page, Publication, compile, links};
use camino::{Utf8Path, Utf8PathBuf};
use pulldown_cmark::{Event, HeadingLevel, Tag, TagEnd};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
};
use zellij_core::{Error, Result, files, output::StaticOutput, site::SiteInput};

pub struct Source {
    pub files: BTreeMap<Utf8PathBuf, Vec<u8>>,
    pub revision: String,
    pub template: String,
    pub settings: zellij_core::pdf::Settings,
}
impl Source {
    /// Exact print inputs, including selected font bytes and TeX configuration.
    /// Unlike the content revision, this changes for print-only overrides.
    pub fn fingerprint(&self) -> String {
        use sha2::{Digest, Sha256};
        let mut hash = Sha256::new();
        hash.update(b"zellij-print-inputs-v1");
        for (path, bytes) in &self.files {
            hash.update((path.as_str().len() as u64).to_be_bytes());
            hash.update(path.as_str().as_bytes());
            hash.update((bytes.len() as u64).to_be_bytes());
            hash.update(bytes);
        }
        format!("{:x}", hash.finalize())
    }
}
pub struct Prepared {
    stage: StaticOutput,
    pub source: Source,
    pub destination: Utf8PathBuf,
    report: BuildReport,
    /// Optional features needed by the generated Next documents.
    pub features: Vec<&'static str>,
    delivery: Option<Utf8PathBuf>,
}
impl Prepared {
    /// Publish only after the caller has verified the PDF and written its receipt.
    pub fn publish(self) -> Result<BuildReport> {
        let path = self.destination.join("book.pdf");
        let metadata = fs::symlink_metadata(&path)?;
        if !metadata.is_file()
            || metadata.file_type().is_symlink()
            || !fs::read(&path)?.starts_with(b"%PDF-")
        {
            return Err(invalid("toolchain did not produce a regular PDF"));
        }
        if let Some(delivery) = &self.delivery {
            // Only the finished artifact and receipt enter the serving image.
            // Source, logs and intermediate files stay in the private stage.
            let receipt_path = self.destination.join("pdf.json");
            let metadata = fs::symlink_metadata(&receipt_path)?;
            if !metadata.is_file()
                || metadata.file_type().is_symlink()
                || metadata.len() > 1024 * 1024
            {
                return Err(invalid("missing or invalid PDF receipt"));
            }
            let receipt: serde_json::Value = serde_json::from_slice(&fs::read(&receipt_path)?)
                .map_err(|_| invalid("invalid PDF receipt"))?;
            use sha2::{Digest, Sha256};
            if receipt["revision"] != self.source.revision
                || receipt["pdf_sha256"] != format!("{:x}", Sha256::digest(fs::read(&path)?))
            {
                return Err(invalid(
                    "PDF receipt does not match the publication and artifact",
                ));
            }
            fs::create_dir_all(delivery)?;
            fs::rename(&path, delivery.join("book.pdf"))?;
            fs::rename(receipt_path, delivery.join("pdf.json"))?;
            fs::remove_dir_all(&self.destination)?;
        }
        self.stage.publish()?;
        Ok(self.report)
    }
}
/// Resolve the manuscript once, then stage the website and its exact print inputs.
/// Standalone export uses its own owned output directory and leaves the site alone.
pub fn prepare(
    source: &SiteInput,
    output: &Utf8Path,
    options: BuildOptions<'_>,
    with_site: bool,
) -> Result<Prepared> {
    prepare_output(
        source,
        output,
        options,
        if with_site {
            Output::Portable
        } else {
            Output::Standalone
        },
    )
}

/// Compile print inputs and inert Next documents from one publication snapshot.
/// The caller typesets before publishing; only the PDF and receipt are delivered.
pub fn prepare_hosted(
    source: &SiteInput,
    output: &Utf8Path,
    options: BuildOptions<'_>,
) -> Result<Prepared> {
    prepare_output(source, output, options, Output::Hosted)
}

/// Use the same checked inputs and typesetter with no book front matter.
pub fn prepare_document(source: &SiteInput, output: &Utf8Path) -> Result<Prepared> {
    prepare_output(source, output, BuildOptions::default(), Output::Document)
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Output {
    Document,
    Standalone,
    Portable,
    Hosted,
}

fn prepare_output(
    source: &SiteInput,
    output: &Utf8Path,
    options: BuildOptions<'_>,
    layout: Output,
) -> Result<Prepared> {
    let mut diagnostics = Diagnostics::new(source.root());
    let compiled = compile(
        source,
        options,
        &mut diagnostics,
        None,
        layout == Output::Hosted,
        Some(layout),
        true,
    )?;
    let stage = StaticOutput::prepare(&compiled.root, output)?;
    if matches!(layout, Output::Portable | Output::Hosted) {
        files::write_files(
            &stage.directory,
            &compiled
                .files
                .iter()
                .map(|(p, b)| (p.as_path(), b.as_slice()))
                .collect::<Vec<_>>(),
            false,
        )?;
    }
    let delivery = (layout == Output::Hosted).then(|| stage.directory.join("assets/pdf"));
    let destination = match layout {
        Output::Standalone | Output::Document => stage.directory.clone(),
        Output::Portable => stage.directory.join("_zellij/pdf"),
        Output::Hosted => stage.directory.join(".zel-pdf-work"),
    };
    fs::create_dir_all(&destination)?;
    Ok(Prepared {
        stage,
        source: compiled.pdf.expect("requested print source"),
        destination,
        delivery,
        features: compiled.features,
        report: BuildReport {
            pages: compiled.pages,
            warnings: diagnostics.warnings(),
        },
    })
}

/// Check print compatibility without a runtime or filesystem writes.
pub fn check(source: &SiteInput) -> Result<()> {
    let mut diagnostics = Diagnostics::new(source.root());
    compile(
        source,
        BuildOptions::default(),
        &mut diagnostics,
        None,
        false,
        Some(Output::Standalone),
        false,
    )?;
    Ok(())
}
pub(crate) fn invalid(message: impl std::fmt::Display) -> Error {
    Error::InvalidArgument(format!("PDF: {message}"))
}
fn tex(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            '\\' => "\\textbackslash{}".into(),
            '{' => "\\{".into(),
            '}' => "\\}".into(),
            '$' => "\\$".into(),
            '&' => "\\&".into(),
            '#' => "\\#".into(),
            '%' => "\\%".into(),
            '_' => "\\_".into(),
            '~' => "\\textasciitilde{}".into(),
            '^' => "\\textasciicircum{}".into(),
            '\0' => String::new(),
            _ => c.to_string(),
        })
        .collect()
}
pub(crate) fn link_text(s: &str) -> String {
    // A visible URL is otherwise one unbreakable word inside \href. Keep the
    // destination untouched and add discretionary breaks only to URL labels.
    if !["https://", "http://", "mailto:", "tel:"]
        .iter()
        .any(|prefix| s.starts_with(prefix))
        || s.chars().any(char::is_whitespace)
    {
        return tex(s);
    }
    let mut out = String::new();
    for c in s.chars() {
        out.push_str(&tex(&c.to_string()));
        if matches!(c, ':' | '/' | '.' | '_' | '-' | '?' | '&' | '=' | '#') {
            out.push_str("\\zelurlbreak{}");
        }
    }
    out
}
fn label(page: usize, id: &str) -> String {
    format!(
        "p{page}-{}",
        id.as_bytes()
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect::<String>()
    )
}
struct Writer<'a> {
    book: &'a Publication,
    pages: &'a [Page],
    assets: &'a BTreeMap<Utf8PathBuf, Vec<u8>>,
    files: BTreeMap<Utf8PathBuf, Vec<u8>>,
    images: BTreeMap<Utf8PathBuf, String>,
    notes: BTreeSet<(usize, String)>,
    rtl: bool,
}
impl Writer<'_> {
    fn image(&mut self, relative: &Utf8Path) -> Result<String> {
        if let Some(name) = self.images.get(relative) {
            return Ok(name.clone());
        }
        let bytes = self
            .assets
            .get(relative)
            .ok_or_else(|| invalid(format!("missing image {relative}")))?;
        let ext = relative.extension().unwrap_or("").to_ascii_lowercase();
        // TeX cannot consume SVG/WebP/GIF directly. Refuse instead of losing artwork.
        if !matches!(ext.as_str(), "png" | "jpg" | "jpeg") {
            return Err(invalid(format!(
                "{relative}: print images must be local PNG or JPEG; replace/convert this image before requesting PDF"
            )));
        }
        let name = format!("assets/image-{}.{}", self.images.len(), ext);
        self.files.insert(name.clone().into(), bytes.clone());
        self.images.insert(relative.to_owned(), name.clone());
        Ok(name)
    }
    fn body(
        &mut self,
        page: usize,
        events: &[Event<'_>],
        footnotes: &BTreeMap<String, Vec<Event<'_>>>,
        in_note: bool,
    ) -> Result<String> {
        let mut out = String::new();
        let mut i = 0;
        let mut lists = vec![];
        let mut quotes = vec![];
        let mut cell = 0;
        let mut external_link = false;
        while i < events.len() {
            if let Some(cite) = crate::bibliography::csl::token(&events[i], self.book) {
                out.push_str(&crate::bibliography::csl::latex(
                    &cite.content,
                    crate::bibliography::csl::bibliography_page(self.book),
                    tex,
                    label,
                ));
                i += 1;
                continue;
            }
            match &events[i] {
                Event::Start(Tag::FootnoteDefinition(_)) => {
                    while i < events.len()
                        && !matches!(events[i], Event::End(TagEnd::FootnoteDefinition))
                    {
                        i += 1;
                    }
                }
                Event::Start(Tag::Image { dest_url, .. }) => {
                    let parent = self.pages[page]
                        .output
                        .parent()
                        .unwrap_or(Utf8Path::new(""));
                    let relative = links::resolve(parent, dest_url).ok_or_else(|| invalid("print images must be local PNG/JPEG files without URL queries/fragments"))?;
                    let name = self.image(&relative)?;
                    out.push_str(&format!("\\includegraphics[width=\\linewidth,height=0.65\\textheight,keepaspectratio]{{{name}}}"));
                    // Alt text is retained as a print caption, not discarded.
                    let mut alt = String::new();
                    i += 1;
                    while i < events.len() && !matches!(events[i], Event::End(TagEnd::Image)) {
                        if let Event::Text(s) | Event::Code(s) = &events[i] {
                            alt.push_str(s);
                        }
                        i += 1;
                    }
                    if !alt.trim().is_empty() {
                        out.push_str(&format!("\\par{{\\small\\itshape {}}}\\par\n", tex(&alt)));
                    }
                }
                Event::Start(Tag::Link { dest_url, id, .. }) => {
                    if id.starts_with(crate::terms::USE_PREFIX) {
                        let anchor = label(page, id);
                        out.push_str(&format!(
                            "\\leavevmode\\hypertarget{{{anchor}}}{{}}\\label{{{anchor}}}"
                        ));
                    }
                    external_link = dest_url.starts_with("https:")
                        || dest_url.starts_with("http:")
                        || dest_url.starts_with("mailto:")
                        || dest_url.starts_with("tel:");
                    if external_link {
                        // Escape every TeX metacharacter; URLs are arguments, never commands.
                        out.push_str(&format!("\\href{{{}}}{{", tex(dest_url)));
                    } else {
                        if dest_url.contains('?') {
                            return Err(invalid("PDF links cannot retain URL query parameters"));
                        }
                        let (path, fragment) = dest_url.split_once('#').unwrap_or((dest_url, ""));
                        let target = if path.is_empty() {
                            page
                        } else {
                            let relative = links::resolve(
                                self.pages[page]
                                    .output
                                    .parent()
                                    .unwrap_or(Utf8Path::new("")),
                                path,
                            )
                            .ok_or_else(|| invalid("invalid print link"))?;
                            self.pages.iter().position(|p| p.output == relative).ok_or_else(|| invalid(format!("{dest_url}: PDF links must target a book page or an HTTP(S)/mailto/tel URL")))?
                        };
                        let fragment = links::decode(fragment)
                            .ok_or_else(|| invalid("invalid link fragment"))?;
                        out.push_str(&format!("\\hyperlink{{{}}}{{", label(target, &fragment)));
                    }
                }
                Event::End(TagEnd::Link) => {
                    out.push('}');
                    external_link = false;
                }
                Event::Start(Tag::Heading { level, id, .. }) => {
                    let command = match level {
                        HeadingLevel::H1 | HeadingLevel::H2 => "section",
                        HeadingLevel::H3 => "subsection",
                        _ => "subsubsection",
                    };
                    out.push_str(&format!(
                        "\\zelheadingroom\\hypertarget{{{}}}{{}}\\{command}*{{",
                        label(page, id.as_deref().unwrap_or(""))
                    ));
                }
                Event::End(TagEnd::Heading(_)) => out.push_str("}\n"),
                Event::Start(Tag::Paragraph) => {}
                Event::End(TagEnd::Paragraph) => out.push_str("\n\n"),
                Event::Start(Tag::Emphasis) => out.push_str("\\emph{"),
                Event::Start(Tag::Strong) => out.push_str("\\textbf{"),
                Event::Start(Tag::Strikethrough) => out.push_str("\\st{"),
                Event::End(TagEnd::Emphasis | TagEnd::Strong | TagEnd::Strikethrough) => {
                    out.push('}')
                }
                Event::Start(Tag::BlockQuote(kind)) => {
                    let statement = if kind.is_none()
                        && let Some(h) = crate::statements::header(&events[i + 1..])?
                    {
                        i += h.consumed;
                        Some(self.book.statement(&h.id))
                    } else {
                        None
                    };
                    quotes.push(statement.map(|s| s.kind));
                    if let Some(s) = statement {
                        out.push_str(&format!("\\zelheadingroom\\begin{{quote}}\\hypertarget{{{}}}{{}}\n{{\\sffamily\\bfseries\\color{{zelaccent}} {}}}\\par\\nobreak\n", label(page,&s.anchor),tex(&s.heading())));
                    } else {
                        out.push_str("\\begin{quote}\n");
                        if let Some(kind) = kind {
                            out.push_str(&format!("\\textbf{{{kind:?}}}\\par\n"));
                        }
                    }
                }
                Event::End(TagEnd::BlockQuote(_)) => {
                    if let Some(Some(kind)) = quotes.pop()
                        && kind.proof()
                    {
                        out.push_str("\\par\\nobreak\\hfill\\rule{0.45em}{0.45em}\\par\n");
                    }
                    out.push_str("\\end{quote}\n");
                }
                Event::Start(Tag::List(start)) => {
                    if lists.len() >= 4 {
                        return Err(invalid("print lists support at most four nesting levels"));
                    }
                    let name = if start.is_some() {
                        "enumerate"
                    } else {
                        "itemize"
                    };
                    out.push_str(&format!("\\begin{{{name}}}\n"));
                    if let Some(n) = start
                        && *n > 1
                    {
                        let counter = ["enumi", "enumii", "enumiii", "enumiv"]
                            [lists.iter().filter(|name| **name == "enumerate").count()];
                        out.push_str(&format!("\\setcounter{{{counter}}}{{{}}}\n", n - 1));
                    }
                    lists.push(name);
                }
                Event::End(TagEnd::List(_)) => {
                    let name = lists.pop().ok_or_else(|| invalid("unbalanced list"))?;
                    out.push_str(&format!("\\end{{{name}}}\n"));
                }
                Event::Start(Tag::Item) => out.push_str("\\item "),
                Event::End(TagEnd::Item) => out.push('\n'),
                Event::Start(Tag::CodeBlock(_)) => {
                    if self.rtl {
                        out.push_str("\\begingroup\\pardir TLT\\textdir TLT\n");
                    }
                    out.push_str("\\begin{quote}\\small\\ttfamily\\raggedright\n");
                    i += 1;
                    while i < events.len() && !matches!(events[i], Event::End(TagEnd::CodeBlock)) {
                        if let Event::Text(s) = &events[i] {
                            for line in s.lines() {
                                out.push_str(
                                    &tex(line).replace(' ', "\\ ").replace('\t', "\\ \\ \\ \\ "),
                                );
                                out.push_str("\\strut\\par\n");
                            }
                        }
                        i += 1;
                    }
                    out.push_str("\\end{quote}\n");
                    if self.rtl {
                        out.push_str("\\endgroup\n");
                    }
                }
                Event::Code(s) => {
                    if self.rtl {
                        out.push_str("{\\textdir TLT ");
                    }
                    out.push_str(&format!(
                        "\\texttt{{{}}}",
                        if external_link { link_text(s) } else { tex(s) }
                    ));
                    if self.rtl {
                        out.push('}');
                    }
                }
                Event::Text(s) => {
                    out.push_str(&if external_link { link_text(s) } else { tex(s) });
                }
                Event::InlineMath(s) | Event::DisplayMath(s) => {
                    if let crate::equations::Expression::Numbered { id, tex: body } =
                        crate::equations::expression(
                            s,
                            matches!(&events[i], Event::DisplayMath(_)),
                        )?
                    {
                        let eq = self.book.equation(&id);
                        out.push_str(&format!("\\hypertarget{{{}}}{{}}\n\\begin{{equation*}}\\tag{{{}}}{}\n\\end{{equation*}}\n", label(page, &eq.anchor), eq.number, body));
                        i += 1;
                        continue;
                    }
                    if matches!(&events[i], Event::DisplayMath(_)) {
                        out.push_str(&format!("\\[{s}\\]\n"));
                    } else {
                        out.push_str(&format!("\\({s}\\)"));
                    }
                }
                Event::SoftBreak => out.push(' '),
                Event::HardBreak => out.push_str("\\newline\n"),
                Event::Rule => out.push_str("\\par\\noindent\\rule{\\linewidth}{0.4pt}\\par\n"),
                Event::TaskListMarker(done) => out.push_str(if *done { "[x] " } else { "[ ] " }),
                Event::FootnoteReference(id) => {
                    if in_note {
                        return Err(invalid("nested print footnotes are unsupported"));
                    }
                    let note = footnotes
                        .get(id.as_ref())
                        .ok_or_else(|| invalid("undefined footnote"))?;
                    let anchor = format!("fn{}", label(page, id));
                    if self.notes.insert((page, id.to_string())) {
                        out.push_str(&format!(
                            "\\footnote{}{{\\hypertarget{{{}}}{{}}\\label{{{anchor}}}{}}}",
                            crate::bibliography::csl::note_number(
                                self.book,
                                self.pages[page].output.as_str(),
                                id
                            )
                            .map(|n| format!("[{n}]"))
                            .unwrap_or_default(),
                            label(page, id),
                            self.body(page, note, footnotes, true)?
                        ));
                    } else {
                        out.push_str(&format!("\\textsuperscript{{\\ref{{{anchor}}}}}"));
                    }
                }
                Event::Start(Tag::Table(alignments)) => {
                    if alignments.is_empty() || alignments.len() > 6 {
                        return Err(invalid("print tables support one to six columns"));
                    }
                    let count = alignments.len();
                    out.push_str(&format!(
                        "\\begin{{longtable}}{{{}}}\\toprule\n",
                        format!("p{{\\dimexpr\\linewidth/{count}-2\\tabcolsep\\relax}}")
                            .repeat(count)
                    ));
                }
                Event::Start(Tag::TableHead | Tag::TableRow) => cell = 0,
                Event::Start(Tag::TableCell) => {
                    if cell > 0 {
                        out.push_str(" & ");
                    }
                    cell += 1;
                }
                Event::End(TagEnd::TableCell) => {}
                Event::End(TagEnd::TableHead) => out.push_str(" \\\\\\midrule\\endhead\n"),
                Event::End(TagEnd::TableRow) => out.push_str(" \\\\\n"),
                Event::End(TagEnd::Table) => out.push_str("\\bottomrule\\end{longtable}\n"),
                other => {
                    return Err(invalid(format!(
                        "unsupported print Markdown construct: {other:?}"
                    )));
                }
            }
            i += 1;
        }
        Ok(out)
    }
}
pub(crate) fn compose(
    book: &Publication,
    pages: &[Page],
    rewritten: &[Vec<Event<'static>>],
    assets: &BTreeMap<Utf8PathBuf, Vec<u8>>,
    settings: &zellij_core::pdf::Settings,
    selected_fonts: Option<&crate::fonts::Assets>,
    layout: Output,
) -> Result<Source> {
    let document = layout == Output::Document;
    settings.validate()?;
    let m = &book.manifest;
    let language = crate::print_language::Language::resolve(m, settings)?;
    let mut w = Writer {
        book,
        pages,
        assets,
        files: BTreeMap::new(),
        images: BTreeMap::new(),
        notes: BTreeSet::new(),
        rtl: language.rtl,
    };
    let mut out = include_str!("../assets/book.tex")
        .replace("@PAPER@", settings.paper.latex())
        .replace("@FONT_SIZE@", &settings.font_size.to_string());
    out = out.replace(
        "\\usepackage{hyperref,bookmark}",
        &format!("{}\\usepackage{{hyperref,bookmark}}", language.preamble()),
    );
    let fonts = crate::fonts::print_roles(&m.typography, settings);
    for (font, folder, assets, options, family, command) in [
        (
            zellij_core::pdf::Font::Amiri,
            "amiri",
            crate::print_language::AMIRI,
            crate::print_language::AMIRI_OPTIONS,
            "zelAmiri",
            "zelamiri",
        ),
        (
            zellij_core::pdf::Font::Libertinus,
            "libertinus",
            crate::print_language::LIBERTINUS,
            crate::print_language::LIBERTINUS_OPTIONS,
            "zelLibertinus",
            "zellibertinus",
        ),
    ] {
        if fonts.contains(&Some(font)) || (language.rtl && font == zellij_core::pdf::Font::Amiri) {
            for (name, bytes) in assets {
                w.files
                    .insert(format!("fonts/{folder}/{name}").into(), bytes.to_vec());
            }
            let regular = if folder == "amiri" {
                "Amiri-Regular.ttf"
            } else {
                "LibertinusSerif-Regular.otf"
            };
            out.push_str(&format!(
                "\\newfontfamily\\{command}[{options},{}NFSSFamily={family}]{{{regular}}}\n",
                if language.rtl {
                    "Script=Arabic,Language=Arabic,"
                } else {
                    ""
                }
            ));
        }
    }
    for family in fonts
        .into_iter()
        .flatten()
        .filter_map(zellij_core::pdf::Font::download)
        .collect::<BTreeSet<_>>()
    {
        if let Some(selected) = selected_fonts {
            for (name, bytes) in selected.files(family)? {
                w.files.insert(
                    format!("fonts/{}/{name}", family.id()).into(),
                    bytes.clone(),
                );
            }
        }
        out.push_str(&crate::fonts::tex(family));
    }
    if language.rtl {
        let options = crate::print_language::AMIRI_OPTIONS;
        for family in ["rm", "sf", "tt"] {
            out.push_str(&format!(
                "\\babelfont{{{family}}}[{options}]{{Amiri-Regular.ttf}}\n"
            ));
        }
        out.push_str("\\babelfont[english]{rm}{Latin Modern Roman}\n\\babelfont[english]{sf}{Latin Modern Sans}\n\\babelfont[english]{tt}{Latin Modern Mono}\n");
    }
    match m.edition {
        zellij_core::book::Edition::Classic => {}
        zellij_core::book::Edition::Technical => {
            out.push_str(include_str!("../assets/book-technical.tex"))
        }
        zellij_core::book::Edition::Study => out.push_str(include_str!("../assets/book-study.tex")),
    }
    // Override chapter openings independently of the cover and web edition.
    // Only internal template fragments are selected; authored strings never become TeX.
    if let Some(style) = &settings.style {
        if let Some(chapter) = style.chapter_style.filter(|chapter| *chapter != m.edition) {
            let template = match chapter {
                zellij_core::book::Edition::Classic => include_str!("../assets/book.tex"),
                zellij_core::book::Edition::Technical => {
                    include_str!("../assets/book-technical.tex")
                }
                zellij_core::book::Edition::Study => include_str!("../assets/book-study.tex"),
            };
            let start = template
                .find("\\makeatletter")
                .expect("internal chapter template");
            let end = template
                .find("\\makeatother")
                .expect("internal chapter template")
                + "\\makeatother".len();
            out.push_str(&template[start..end]);
            out.push('\n');
        }
        if let Some(color) = &style.accent {
            out.push_str(&format!(
                "\\definecolor{{zelaccent}}{{HTML}}{{{}}}\n",
                &color[1..]
            ));
        }
        if let Some(spacing) = style.line_spacing {
            out.push_str(&format!("\\linespread{{{}}}\n", spacing.latex()));
        }
        if let Some(m) = &style.margins {
            out.push_str(&format!(
                "\\geometry{{left={}mm,right={}mm,top={}mm,bottom={}mm}}\n",
                m.left, m.right, m.top, m.bottom
            ));
        }
    }
    if let Some(font) = fonts[0] {
        out.push_str(&format!(
            "\\renewcommand{{\\familydefault}}{{{}}}\n",
            font.default_family()
        ));
    }
    if let Some(font) = fonts[2] {
        out.push_str(&format!(
            "\\renewcommand{{\\ttdefault}}{{{}}}\n",
            font.default_family()
        ));
    }
    let title_font = fonts[1].map_or("", |f| f.latex());
    if m.typography.heading.is_some() && !title_font.is_empty() {
        // Standard book-class spacing, with the configured family applied to
        // section headings too. Styling stays outside text/bookmark arguments.
        out.push_str("\\makeatletter\n");
        for (command, level, size, before, after) in [
            (
                "section",
                1,
                "Large",
                "-3.5ex \\@plus -1ex \\@minus -.2ex",
                "2.3ex \\@plus .2ex",
            ),
            (
                "subsection",
                2,
                "large",
                "-3.25ex \\@plus -1ex \\@minus -.2ex",
                "1.5ex \\@plus .2ex",
            ),
            (
                "subsubsection",
                3,
                "normalsize",
                "-3.25ex \\@plus -1ex \\@minus -.2ex",
                "1.5ex \\@plus .2ex",
            ),
        ] {
            out.push_str(&format!("\\renewcommand\\{command}{{\\@startsection{{{command}}}{{{level}}}{{\\z@}}{{{before}}}{{{after}}}{{\\normalfont\\{size}{title_font}\\bfseries}}}}\n"));
        }
        out.push_str("\\makeatother\n");
    }
    out = out.replace("@TITLE_FONT@", title_font);
    let chapters = book.entries.iter().filter(|e| e.kind == "chapter").count();
    if chapters >= 100 {
        out.push_str(
            &include_str!("../assets/book-long-contents.tex")
                .replace("@CHAPTER_LIMIT@", &(chapters + 1).to_string()),
        );
    }
    if language.rtl {
        // LuaTeX's RTL paragraphs interpret raggedright relative to their
        // reading direction. Replacing it with raggedleft would align left.
        out.push_str("\\hypersetup{pdflang=ar}\n");
    }
    if document {
        out.push_str(&format!("\\hypersetup{{pdftitle={{{}}}}}\n\\begin{{document}}\n\\pagestyle{{plain}}\n\\setcounter{{secnumdepth}}{{-1}}\n",tex(&m.title)));
    } else {
        out.push_str(&format!("\\hypersetup{{pdftitle={{{}}},pdfauthor={{{}}},pdfsubject={{{}}}}}\n\\begin{{document}}\n\\frontmatter\n", tex(&m.title), tex(&m.authors.iter().map(|a|a.0.as_str()).collect::<Vec<_>>().join(", ")), book.revision));
        if m.edition.is_classic() {
            out.push_str(&format!("\\begin{{titlepage}}\\centering\n\\vspace*{{0.08\\textheight}}\n{{\\Huge{}\\bfseries\\color{{zelaccent}} {}\\par}}\n", title_font, tex(&m.title)));
        } else {
            out.push_str(&format!(
                "\\begin{{titlepage}}\\zelcover{{{}}}\n",
                tex(&m.title)
            ));
        }
        if book.entries[0].source.is_none() {
            out.push_str(&format!(
                "\\hypertarget{{{}}}{{}}\n",
                label(book.entries[0].index, "")
            ));
            out.push_str(&format!(
                "\\hypertarget{{{}}}{{}}\n",
                label(book.entries[0].index, "_zel-title")
            ));
        }
        if let Some(s) = &m.subtitle {
            out.push_str(&format!(
                "\\vspace{{1.2em}}{{\\Large {}\\par}}\n",
                tex(&s.0)
            ));
        }
        if let Some(c) = &m.cover {
            let name = w.image(Utf8Path::new(&c.image))?;
            out.push_str(&format!("\\vfill\\includegraphics[width=0.65\\linewidth,height=0.45\\textheight,keepaspectratio]{{{name}}}\\par\n"));
        }
        out.push_str(&format!(
            "\\vfill{{\\large {}\\par}}\\end{{titlepage}}\n\\tableofcontents\n",
            tex(&m
                .authors
                .iter()
                .map(|a| a.0.as_str())
                .collect::<Vec<_>>()
                .join(" · "))
        ));
    }
    let mut main = false;
    let mut appendix = false;
    let mut part = None;
    for entry in &book.entries {
        let page = &pages[entry.index];
        if page.markdown.has_mermaid || page.markdown.has_mindmap {
            return Err(invalid(format!(
                "{}: diagram fences need a static PNG/JPEG print equivalent",
                page.source
            )));
        }
        if entry.kind == "chapter" && !main {
            out.push_str("\\mainmatter\n");
            main = true;
        }
        if entry.kind == "appendix" && !appendix {
            out.push_str("\\appendix\n");
            appendix = true;
        }
        if entry.part != part {
            if let Some(id) = &entry.part {
                let title = m
                    .chapters
                    .iter()
                    .find_map(|e| match e {
                        zellij_core::book::Entry::Part(p) if &p.id == id => Some(p.title.as_str()),
                        _ => None,
                    })
                    .expect("resolved part");
                out.push_str(&format!("\\part{{{}}}\n", tex(title)));
            }
            part = entry.part.clone();
        }
        if entry.kind == "bibliography" {
            out.push_str(&format!(
                "\\backmatter\n\\chapter{{{}}}\n\\hypertarget{{{}}}{{}}\n\\hypertarget{{{}}}{{}}\n",
                tex(&entry.title),
                label(entry.index, ""),
                label(entry.index, "_zel-title")
            ));
            if book.bibliography.as_ref().unwrap().references.is_empty() {
                out.push_str("No references cited.\\par\n");
            }
            if let Some(bib) = book.bibliography.as_ref().filter(|b| b.csl.is_some()) {
                out.push_str(&crate::bibliography::csl::bibliography_latex(
                    bib,
                    entry.index,
                    tex,
                    label,
                ));
                continue;
            }
            for reference in &book
                .bibliography
                .as_ref()
                .expect("resolved bibliography")
                .references
            {
                out.push_str(&format!("\\par\\addvspace{{0.8\\baselineskip}}\\hypertarget{{{}}}{{}}\\noindent\\hangindent=2em\\hangafter=1 \\textbf{{[{}]}} {}", label(entry.index, &reference.anchor), reference.number, tex(&reference.text)));
                if let Some(url) = &reference.url {
                    out.push_str(&format!(
                        " \\href{{{}}}{{{}}}",
                        tex(url),
                        link_text(reference.link_text.as_deref().unwrap_or("Online source"))
                    ));
                }
                out.push_str("\\par\n");
            }
            continue;
        }
        if let Some(collection) = crate::terms::collection_for_page(book, page) {
            out.push_str(&crate::terms::latex(
                collection,
                entry.index,
                book,
                label,
                tex,
            ));
            continue;
        }
        if entry.source.is_none() {
            continue;
        }
        if document {
            if page.markdown.has_h1 {
                out.push_str(&format!("\\chapter*{{{}}}\n", tex(&page.markdown.title)));
            }
        } else if entry.kind == "title-page" {
            // Authored home content follows the printed contents on its own
            // page; it must not become part of the contents page's body.
            let title = tex(&page.markdown.title);
            out.push_str(&format!(
                "\\clearpage\\markboth{{{title}}}{{{title}}}\\thispagestyle{{plain}}\n"
            ));
        } else {
            out.push_str(&format!("\\chapter{{{}}}\n", tex(&page.markdown.title)));
        }
        out.push_str(&format!(
            "\\hypertarget{{{}}}{{}}\n",
            label(entry.index, "")
        ));
        if !page.markdown.has_h1 {
            out.push_str(&format!(
                "\\hypertarget{{{}}}{{}}\n",
                label(entry.index, "_zel-title")
            ));
        }
        let mut events = rewritten[entry.index].clone();
        // The first authored H1 supplies the chapter title. Preserve its link target.
        if entry.kind != "title-page"
            && let Some(start) = events.iter().position(|e| {
                matches!(
                    e,
                    Event::Start(Tag::Heading {
                        level: HeadingLevel::H1,
                        ..
                    })
                )
            })
        {
            if let Event::Start(Tag::Heading { id, .. }) = &events[start] {
                out.push_str(&format!(
                    "\\hypertarget{{{}}}{{}}\n",
                    label(entry.index, id.as_deref().unwrap_or(""))
                ));
            }
            let end = start
                + events[start..]
                    .iter()
                    .position(|e| matches!(e, Event::End(TagEnd::Heading(_))))
                    .unwrap();
            events.drain(start..=end);
        }
        let mut notes = BTreeMap::new();
        for (i, event) in events.iter().enumerate() {
            if let Event::Start(Tag::FootnoteDefinition(id)) = event {
                let end = i
                    + 1
                    + events[i + 1..]
                        .iter()
                        .position(|e| matches!(e, Event::End(TagEnd::FootnoteDefinition)))
                        .unwrap();
                notes.insert(id.to_string(), events[i + 1..end].to_vec());
            }
        }
        out.push_str(&w.body(entry.index, &events, &notes, false)?);
        for id in notes.keys() {
            if !w.notes.contains(&(entry.index, id.clone())) {
                return Err(invalid(format!(
                    "{}: footnote {id:?} has no footnote reference; add [^{id}] or remove its definition",
                    page.source
                )));
            }
        }
        out.push_str("\n\\clearpage\n");
    }
    out.push_str("\\end{document}\n");
    w.files.insert("book.tex".into(), out.into_bytes());
    w.files.insert(
        "publication.json".into(),
        serde_json::to_vec_pretty(book).map_err(|e| invalid(e.to_string()))?,
    );
    Ok(Source {
        files: w.files,
        revision: book.revision.clone(),
        template: format!("{}-v1", m.edition.as_str()),
        settings: settings.clone(),
    })
}
