//! Custom CSL, resolved once in publication reading order.
mod input;
mod render;
use super::{Bibliography, Reference, cluster, identifier, invalid};
use crate::{Page, Publication};
use camino::Utf8Path;
use hayagriva::citationberg::{StyleClass, taxonomy::Locator};
use hayagriva::{
    BibliographyDriver, BibliographyRequest, CitationItem, CitationRequest, LocatorPayload,
    SpecificLocator,
};
use pulldown_cmark::{Event, Tag, TagEnd};
pub use render::Node;
pub(crate) use render::{html, latex, plain, tree};
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet};
use zellij_core::Result;

const TOKEN: &str = "zellij-resolved-csl:";
type NoteNumbers = BTreeMap<String, BTreeMap<String, usize>>;
#[derive(Clone, Debug, Serialize)]
pub struct Citation {
    pub page: String,
    pub ordinal: usize,
    pub note: Option<String>,
    pub content: Vec<Node>,
}
#[derive(Clone, Debug, Serialize)]
pub struct Csl {
    pub style_id: String,
    pub locale: String,
    pub note_style: bool,
    pub has_bibliography: bool,
    pub hanging_indent: bool,
    pub second_field_align: Option<&'static str>,
    pub line_spacing: u8,
    pub entry_spacing: u8,
    pub input_hashes: BTreeMap<String, String>,
    pub citations: Vec<Citation>,
    pub note_numbers: NoteNumbers,
    #[serde(skip)]
    pub(crate) inputs: input::Inputs,
    #[serde(skip)]
    catalog: Catalog,
}
#[derive(Clone, Debug)]
enum Catalog {
    Json(Vec<hayagriva::citationberg::json::Item>),
    Bib(Vec<hayagriva::Entry>),
}
#[derive(Debug)]
struct Occurrence {
    page: String,
    ordinal: usize,
    items: Vec<super::Cite>,
    note: Option<String>,
    number: Option<usize>,
}
fn reference(id: String, title: String, source_id: Option<String>) -> Reference {
    Reference {
        id: id.clone(),
        source_id,
        number: 0,
        title,
        text: String::new(),
        anchor: format!("_zel-bib-{id}"),
        href: format!("bibliography.html#_zel-bib-{}", crate::links::encode(&id)),
        url: None,
        link_text: None,
        formatted: None,
        first_field: None,
    }
}
fn strings(value: &Value, depth: usize) -> Result<()> {
    if depth > 16 {
        return Err(invalid("CSL-JSON nesting exceeds 16 levels"));
    }
    match value {
        Value::String(s)
            if s.len() > 16384
                || s.chars()
                    .any(|c| c.is_control() && !matches!(c, '\n' | '\t' | '\r')) =>
        {
            return Err(invalid(
                "CSL-JSON field exceeds 16384 bytes or contains control characters",
            ));
        }
        Value::Object(o) => {
            if o.len() > 256 {
                return Err(invalid("CSL-JSON object exceeds 256 fields"));
            }
            for v in o.values() {
                strings(v, depth + 1)?;
            }
        }
        Value::Array(a) => {
            if depth > 0 && a.len() > 64 {
                return Err(invalid("CSL-JSON field array exceeds 64 items"));
            }
            for v in a {
                strings(v, depth + 1)?;
            }
        }
        _ => {}
    };
    Ok(())
}
// The pinned CSL reader assumes nonempty date-parts and subtracts one from
// months/days without checking zero. Normalize ISO raw dates and validate every
// date field before deserialization, including fields not used by this style.
fn dates(value: &mut Value) -> Result<()> {
    match value {
        Value::Object(o) if o.contains_key("date-parts") || o.contains_key("raw") => {
            if let Some(raw) = o.remove("raw") {
                if o.contains_key("date-parts") {
                    return Err(invalid("CSL dates cannot contain both raw and date-parts"));
                }
                let raw = raw
                    .as_str()
                    .ok_or_else(|| invalid("CSL raw dates must be ISO text"))?;
                let mut parts = vec![];
                let mut circa = false;
                for date in raw.split('/') {
                    let date = if let Some(s) = date.strip_suffix('~') {
                        circa = true;
                        s
                    } else {
                        date
                    };
                    let (sign, date) = date.strip_prefix('-').map_or((1, date), |s| (-1, s));
                    let mut fields = vec![];
                    for (i, part) in date.split('-').enumerate() {
                        if part.is_empty() || !part.bytes().all(|b| b.is_ascii_digit()) {
                            return Err(invalid(
                                "CSL raw dates require ISO year[-month[-day]] with optional ~; ranges require the numeric presentation",
                            ));
                        }
                        let n: i64 = part
                            .parse()
                            .map_err(|_| invalid("CSL date number is out of range"))?;
                        fields.push(Value::from(if i == 0 { sign * n } else { n }));
                    }
                    parts.push(Value::Array(fields));
                }
                o.insert("date-parts".into(), Value::Array(parts));
                if circa {
                    o.insert("circa".into(), Value::Bool(true));
                }
            }
            let parts = o
                .get_mut("date-parts")
                .and_then(Value::as_array_mut)
                .filter(|a| a.len()==1)
                .ok_or_else(|| invalid("custom CSL currently supports single dates; date ranges are unsupported by the processor (use the default numeric presentation to retain ranges)"))?;
            for date in parts {
                let fields = date
                    .as_array_mut()
                    .filter(|a| (1..=3).contains(&a.len()))
                    .ok_or_else(|| invalid("CSL date needs a year and optional month/day"))?;
                for (i, field) in fields.iter_mut().enumerate() {
                    let n = field
                        .as_i64()
                        .or_else(|| field.as_str().and_then(|s| s.parse().ok()))
                        .ok_or_else(|| invalid("CSL dates need integer components"))?;
                    let valid = match i {
                        0 => n != 0 && (-9999..=9999).contains(&n),
                        1 => (1..=12).contains(&n),
                        _ => (1..=31).contains(&n),
                    };
                    if !valid {
                        return Err(invalid(
                            "CSL date year must be nonzero -9999..9999, month 1..12 and day 1..31",
                        ));
                    }
                    *field = Value::from(n);
                }
            }
        }
        Value::Object(o) => {
            for v in o.values_mut() {
                dates(v)?;
            }
        }
        Value::Array(a) => {
            for v in a {
                dates(v)?;
            }
        }
        _ => {}
    }
    Ok(())
}

fn validate_bib_date(date: &biblatex::Date) -> Result<()> {
    let biblatex::DateValue::At(date) = date.value else {
        return Err(invalid(
            "custom CSL currently supports single dates; BibTeX date ranges/open dates require the default numeric presentation",
        ));
    };
    if date.year == 0 || !(-9999..=9999).contains(&date.year) {
        return Err(invalid("custom CSL years must be nonzero -9999..9999"));
    }
    Ok(())
}
pub(super) fn prepare(
    root: &Utf8Path,
    settings: &zellij_core::book::Bibliography,
    bytes: &[u8],
) -> Result<(Csl, Vec<Reference>)> {
    let inputs = input::Inputs::load(root, settings)?;
    let mut refs = vec![];
    let catalog = if settings.source.ends_with(".bib") {
        use biblatex::{ChunksExt, Type};
        let bib = super::bibtex::parsed(bytes)?;
        if bib
            .iter()
            .filter(|e| e.entry_type != biblatex::EntryType::XData)
            .count()
            > 1000
        {
            return Err(invalid(
                "custom CSL catalogs support at most 1000 citable entries",
            ));
        }
        let mut entries = vec![];
        for e in bib
            .iter()
            .filter(|e| e.entry_type != biblatex::EntryType::XData)
        {
            for (name, field) in &e.fields {
                if name.ends_with("date") {
                    match biblatex::PermissiveType::<biblatex::Date>::from_chunks(field) {
                        Ok(biblatex::PermissiveType::Typed(date)) => validate_bib_date(&date)?,
                        _ => {
                            return Err(invalid(format!(
                                "{}: custom CSL needs a typed single date in {name}; literal dates require the numeric presentation",
                                e.key
                            )));
                        }
                    }
                }
                if matches!(
                    name.as_str(),
                    "author"
                        | "bookauthor"
                        | "editor"
                        | "editora"
                        | "editorb"
                        | "editorc"
                        | "translator"
                        | "afterword"
                        | "annotator"
                        | "commentator"
                        | "foreword"
                        | "holder"
                        | "introduction"
                ) {
                    let names = Vec::<biblatex::Person>::from_chunks(field)
                        .map_err(|e| invalid(format!("BibTeX names: {e}")))?;
                    if names.len() > 64 {
                        return Err(invalid("custom CSL name fields support at most 64 people"));
                    }
                }
                if field.format_verbatim().len() > 16384 {
                    return Err(invalid(format!(
                        "{}: CSL field {name} exceeds 16384 bytes",
                        e.key
                    )));
                }
            }
            match e.date() {
                Ok(biblatex::PermissiveType::Typed(date)) => validate_bib_date(&date)?,
                Err(biblatex::RetrievalError::Missing(_)) => {}
                _ => {
                    return Err(invalid(format!(
                        "{}: custom CSL needs a typed single publication date; literal dates require the numeric presentation",
                        e.key
                    )));
                }
            }
            let entry = hayagriva::Entry::try_from(e)
                .map_err(|e| invalid(format!("BibTeX CSL import: {e}")))?;
            refs.push(reference(
                e.key.clone(),
                e.get("title")
                    .map(ChunksExt::format_verbatim)
                    .unwrap_or_else(|| e.key.clone()),
                None,
            ));
            entries.push(entry);
        }
        Catalog::Bib(entries)
    } else {
        let mut values: Value =
            serde_json::from_slice(bytes).map_err(|e| invalid(format!("CSL-JSON: {e}")))?;
        if values.as_array().is_some_and(|a| a.len() > 1000) {
            return Err(invalid(
                "custom CSL catalogs support at most 1000 citable entries",
            ));
        }
        strings(&values, 0)?;
        let items = values
            .as_array_mut()
            .ok_or_else(|| invalid("CSL-JSON catalog must be an array"))?;
        let mut source_ids = BTreeSet::new();
        for value in items.iter_mut() {
            let source_id = match value.get("id") {
                Some(Value::Number(n)) if n.is_u64() => n.to_string(),
                _ => super::required(value, "id")?.into(),
            };
            dates(value).map_err(|e| invalid(format!("CSL item {source_id:?}: {e}")))?;
            if !source_ids.insert(source_id.clone()) {
                return Err(invalid("duplicate CSL source ID"));
            }
            let id = super::string(value, "citation-key")?
                .unwrap_or(&source_id)
                .to_string();
            identifier(&id)?;
            super::required(value, "type")?
                .parse::<hayagriva::citationberg::taxonomy::Kind>()
                .map_err(|_| invalid("unsupported CSL item type"))?;
            let title = super::string(value, "title")?.unwrap_or(&id).to_string();
            refs.push(reference(
                id.clone(),
                title,
                (id != source_id).then_some(source_id),
            ));
            // Preserve every other original CSL field, including editors,
            // translators and original dates, while resolving author-facing IDs.
            value["id"] = Value::String(id);
        }
        Catalog::Json(
            serde_json::from_value(values).map_err(|e| invalid(format!("CSL-JSON: {e}")))?,
        )
    };
    if refs.is_empty() || refs.len() > 1000 {
        return Err(invalid(
            "custom CSL catalogs support 1–1000 citable entries",
        ));
    }
    let mut ids = BTreeSet::new();
    for r in &refs {
        if !ids.insert(&r.id) {
            return Err(invalid("duplicate citation ID"));
        }
    }
    let csl = Csl {
        style_id: inputs.style.info.id.clone(),
        locale: inputs.locale.0.clone(),
        note_style: inputs.style.settings.class == StyleClass::Note,
        has_bibliography: inputs.style.bibliography.is_some(),
        hanging_indent: false,
        second_field_align: None,
        line_spacing: 1,
        entry_spacing: 1,
        input_hashes: inputs
            .bytes
            .iter()
            .map(|(k, v)| (k.clone(), format!("sha256:{:x}", Sha256::digest(v))))
            .collect(),
        citations: vec![],
        note_numbers: BTreeMap::new(),
        inputs,
        catalog,
    };
    Ok((csl, refs))
}
fn scan(
    book: &Publication,
    pages: &[Page],
    note_style: bool,
) -> Result<(Vec<Occurrence>, NoteNumbers)> {
    let mut occurrences = vec![];
    let mut notes_by_page = BTreeMap::new();
    let mut next = 0;
    for entry in &book.entries {
        let page = &pages[entry.index];
        let events = &page.markdown.events;
        let mut defs = BTreeMap::new();
        let mut ordinals = BTreeMap::new();
        let mut ordinal = 0;
        for (i, e) in events.iter().enumerate() {
            if let Event::Start(Tag::FootnoteDefinition(id)) = e {
                if id.starts_with("_zel-csl-") {
                    return Err(invalid("footnote IDs beginning _zel-csl- are reserved"));
                }
                let end = i
                    + 1
                    + events[i + 1..]
                        .iter()
                        .position(|e| matches!(e, Event::End(TagEnd::FootnoteDefinition)))
                        .expect("balanced notes");
                defs.insert(id.to_string(), (i + 1, end));
            }
            if matches!(e,Event::Start(Tag::Link{dest_url,..}) if dest_url.starts_with(super::SCHEME))
            {
                ordinals.insert(i, ordinal);
                ordinal += 1;
            }
        }
        let mut numbers = BTreeMap::new();
        struct Walk<'a> {
            events: &'a [Event<'static>],
            defs: &'a BTreeMap<String, (usize, usize)>,
            ordinals: &'a BTreeMap<usize, usize>,
            page: &'a str,
            note_style: bool,
        }
        impl Walk<'_> {
            fn walk(
                &self,
                start: usize,
                end: usize,
                note: Option<(&str, usize)>,
                next: &mut usize,
                numbers: &mut BTreeMap<String, usize>,
                out: &mut Vec<Occurrence>,
            ) -> Result<()> {
                let mut i = start;
                while i < end {
                    match &self.events[i] {
                        Event::Start(Tag::FootnoteDefinition(id)) => {
                            i = self.defs[id.as_ref()].1;
                        }
                        Event::FootnoteReference(id) => {
                            if note.is_some() {
                                return Err(invalid(
                                    "nested footnotes are unsupported with custom CSL",
                                ));
                            }
                            let &(a, b) = self
                                .defs
                                .get(id.as_ref())
                                .ok_or_else(|| invalid(format!("undefined footnote {id}")))?;
                            if !numbers.contains_key(id.as_ref()) {
                                *next += 1;
                                let n = *next;
                                numbers.insert(id.to_string(), n);
                                self.walk(a, b, Some((id, n)), next, numbers, out)?;
                            }
                        }
                        Event::Start(Tag::Link { dest_url, .. }) => {
                            if let Some(raw) = dest_url.strip_prefix(super::SCHEME) {
                                let items = cluster(raw)?;
                                let (generated, number) = if let Some((_, n)) = note {
                                    (None, Some(n))
                                } else if self.note_style {
                                    *next += 1;
                                    let id = format!("_zel-csl-note-{next}");
                                    numbers.insert(id.clone(), *next);
                                    (Some(id), Some(*next))
                                } else {
                                    (None, None)
                                };
                                out.push(Occurrence {
                                    page: self.page.into(),
                                    ordinal: self.ordinals[&i],
                                    items,
                                    note: generated,
                                    number,
                                });
                                if out.len() > 5000 {
                                    return Err(invalid(
                                        "custom CSL supports at most 5000 citation occurrences",
                                    ));
                                }
                            }
                        }
                        _ => {}
                    }
                    i += 1;
                }
                Ok(())
            }
        }
        Walk {
            events,
            defs: &defs,
            ordinals: &ordinals,
            page: page.output.as_str(),
            note_style,
        }
        .walk(
            0,
            events.len(),
            None,
            &mut next,
            &mut numbers,
            &mut occurrences,
        )?;
        if defs.keys().any(|id| !numbers.contains_key(id)) {
            return Err(invalid(format!(
                "{}: custom CSL requires every footnote definition to be referenced",
                page.source
            )));
        }
        notes_by_page.insert(page.output.to_string(), numbers);
    }
    Ok((occurrences, notes_by_page))
}
fn locator(s: &str) -> (Locator, &str) {
    // Unlabelled locators are pages; known author-facing labels map to CSL
    // variables so localized labels are generated by the style itself.
    for (prefix, kind) in [
        ("pp.", Locator::Page),
        ("p.", Locator::Page),
        ("chap.", Locator::Chapter),
        ("ch.", Locator::Chapter),
        ("sec.", Locator::Section),
        ("§", Locator::Section),
        ("vol.", Locator::Volume),
        ("para.", Locator::Paragraph),
        ("line ", Locator::Line),
        ("lines ", Locator::Line),
        ("page ", Locator::Page),
        ("pages ", Locator::Page),
        ("chapter ", Locator::Chapter),
        ("chapters ", Locator::Chapter),
        ("section ", Locator::Section),
        ("sections ", Locator::Section),
        ("volume ", Locator::Volume),
        ("volumes ", Locator::Volume),
        ("paragraph ", Locator::Paragraph),
        ("paragraphs ", Locator::Paragraph),
    ] {
        if let Some(rest) = s
            .strip_prefix(prefix)
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            return (kind, rest);
        }
    }
    (Locator::Page, s)
}
pub(super) fn resolve(book: &mut Publication, pages: &[Page]) -> Result<()> {
    let (occurrences, numbers) = scan(
        book,
        pages,
        book.bibliography
            .as_ref()
            .unwrap()
            .csl
            .as_ref()
            .unwrap()
            .note_style,
    )?;
    let bib = book.bibliography.as_mut().unwrap();
    let csl = bib.csl.as_mut().unwrap();
    let all_ids: BTreeSet<_> = bib.references.iter().map(|r| r.id.clone()).collect();
    let mut cited = BTreeSet::new();
    let mut count = 0;
    for o in &occurrences {
        for item in &o.items {
            count += 1;
            if !all_ids.contains(&item.id) {
                return Err(invalid(format!(
                    "{}: undefined citation {:?}",
                    o.page, item.id
                )));
            }
            cited.insert(item.id.clone());
        }
    }
    if count > 10000
        || csl
            .inputs
            .work
            .saturating_mul(count.max(bib.references.len()))
            > 10_000_000
    {
        return Err(invalid(
            "custom CSL processing exceeds the 10000-item or style-work budget; split the publication or simplify the style",
        ));
    }
    let include = book.manifest.bibliography.as_ref().unwrap().include_uncited;
    let inputs = &csl.inputs;
    macro_rules! run {
        ($entries:expr,$key:expr) => {{
            let entries = $entries;
            let map: BTreeMap<_, _> = entries.iter().map(|e| (($key)(e), e)).collect();
            let mut driver = BibliographyDriver::new();
            for o in &occurrences {
                let items = o
                    .items
                    .iter()
                    .map(|c| {
                        CitationItem::with_locator(
                            map[c.id.as_str()],
                            c.locator.as_deref().map(|s| {
                                let (k, v) = locator(s);
                                SpecificLocator(k, LocatorPayload::Str(v))
                            }),
                        )
                    })
                    .collect();
                driver.citation(CitationRequest::new(
                    items,
                    &inputs.style,
                    Some(inputs.locale.clone()),
                    &inputs.locales,
                    o.number,
                ));
            }
            if include {
                for id in &all_ids {
                    if !cited.contains(id) {
                        let mut item = CitationItem::with_entry(map[id.as_str()]);
                        item.hidden = true;
                        driver.citation(CitationRequest::new(
                            vec![item],
                            &inputs.style,
                            Some(inputs.locale.clone()),
                            &inputs.locales,
                            None,
                        ));
                    }
                }
            }
            driver.finish(BibliographyRequest::new(
                &inputs.style,
                Some(inputs.locale.clone()),
                &inputs.locales,
            ))
        }};
    }
    let rendered = match &csl.catalog {
        Catalog::Bib(e) => run!(e, |e: &hayagriva::Entry| e.key().to_string()),
        Catalog::Json(e) => run!(e, |e: &hayagriva::citationberg::json::Item| e
            .id()
            .unwrap()
            .into_owned()),
    };
    let mut budget = 16 * 1024 * 1024;
    for (o, c) in occurrences.iter().zip(&rendered.citations) {
        let ids = o.items.iter().map(|c| c.id.clone()).collect::<Vec<_>>();
        csl.citations.push(Citation {
            page: o.page.clone(),
            ordinal: o.ordinal,
            note: o.note.clone(),
            content: render::convert(&c.citation, &ids, csl.has_bibliography, &mut budget)?,
        });
    }
    csl.note_numbers = numbers;
    if let Some(output) = rendered.bibliography {
        csl.hanging_indent = output.hanging_indent;
        csl.second_field_align = output.second_field_align.map(|a| match a {
            hayagriva::citationberg::SecondFieldAlign::Flush => "flush",
            hayagriva::citationberg::SecondFieldAlign::Margin => "margin",
        });
        csl.line_spacing = output
            .line_spacing
            .get()
            .try_into()
            .map_err(|_| invalid("invalid CSL line spacing"))?;
        csl.entry_spacing = output
            .entry_spacing
            .try_into()
            .map_err(|_| invalid("invalid CSL entry spacing"))?;
        let mut all: BTreeMap<_, _> = std::mem::take(&mut bib.references)
            .into_iter()
            .map(|r| (r.id.clone(), r))
            .collect();
        for (i, item) in output.items.into_iter().enumerate() {
            let mut r = all
                .remove(&item.key)
                .ok_or_else(|| invalid("unknown formatted CSL bibliography identity"))?;
            let nodes = render::convert(&item.content, &[], false, &mut budget)?;
            r.text = plain(&nodes);
            r.number = i + 1;
            r.formatted = Some(nodes);
            r.first_field = item
                .first_field
                .map(|f| {
                    render::convert(&hayagriva::ElemChildren(vec![f]), &[], false, &mut budget)
                })
                .transpose()?;
            bib.references.push(r);
        }
    } else {
        bib.references.clear();
    }
    Ok(())
}
pub(super) fn references(
    events: Vec<Event<'static>>,
    book: &Publication,
    page: &Page,
) -> Result<Vec<Event<'static>>> {
    let csl = book.bibliography.as_ref().unwrap().csl.as_ref().unwrap();
    let mut out = vec![];
    let mut definitions = vec![];
    let mut ordinal = 0;
    let mut iter = events.into_iter();
    while let Some(e) = iter.next() {
        if matches!(&e,Event::Start(Tag::Link{dest_url,..}) if dest_url.starts_with(super::SCHEME))
        {
            let (index, cite) = csl
                .citations
                .iter()
                .enumerate()
                .find(|(_, c)| c.page == page.output.as_str() && c.ordinal == ordinal)
                .ok_or_else(|| invalid("missing resolved CSL occurrence"))?;
            ordinal += 1;
            let token = Event::InlineHtml(format!("{TOKEN}{index}").into());
            if let Some(note) = &cite.note {
                out.push(Event::FootnoteReference(note.clone().into()));
                definitions.extend([
                    Event::Start(Tag::FootnoteDefinition(note.clone().into())),
                    Event::Start(Tag::Paragraph),
                    token,
                    Event::End(TagEnd::Paragraph),
                    Event::End(TagEnd::FootnoteDefinition),
                ]);
            } else {
                out.push(token);
            }
            for e in iter.by_ref() {
                if matches!(e, Event::End(TagEnd::Link)) {
                    break;
                }
            }
        } else {
            out.push(e);
        }
    }
    out.extend(definitions);
    // Definitions may be authored anywhere. Present all notes after the page's
    // prose in their shared reading order, without renumbering authored IDs.
    let mut body = vec![];
    let mut notes = BTreeMap::new();
    let mut iter = out.into_iter();
    while let Some(event) = iter.next() {
        if let Event::Start(Tag::FootnoteDefinition(id)) = &event {
            let number = note_number(book, page.output.as_str(), id)
                .ok_or_else(|| invalid("missing CSL note number"))?;
            let mut note = vec![event];
            for e in iter.by_ref() {
                let end = matches!(e, Event::End(TagEnd::FootnoteDefinition));
                note.push(e);
                if end {
                    break;
                }
            }
            notes.insert(number, note);
        } else {
            body.push(event);
        }
    }
    for note in notes.into_values() {
        body.extend(note);
    }
    Ok(body)
}
pub(crate) fn token<'a>(event: &Event<'_>, book: &'a Publication) -> Option<&'a Citation> {
    let Event::InlineHtml(s) = event else {
        return None;
    };
    let i = s.strip_prefix(TOKEN)?.parse::<usize>().ok()?;
    book.bibliography.as_ref()?.csl.as_ref()?.citations.get(i)
}
pub(crate) fn note_number(book: &Publication, page: &str, id: &str) -> Option<usize> {
    book.bibliography
        .as_ref()?
        .csl
        .as_ref()?
        .note_numbers
        .get(page)?
        .get(id)
        .copied()
}
pub(crate) fn bibliography_page(book: &Publication) -> Option<usize> {
    book.entries
        .iter()
        .find(|e| e.kind == "bibliography")
        .map(|e| e.index)
}
fn bib_classes(c: &Csl) -> Vec<String> {
    let mut classes = vec![
        "zellij-csl-bibliography".into(),
        format!("csl-lines-{}", c.line_spacing),
        format!("csl-space-{}", c.entry_spacing),
    ];
    if c.hanging_indent {
        classes.push("csl-hanging".into());
    }
    if let Some(align) = c.second_field_align {
        classes.push(format!("csl-align-{align}"));
        classes.push("csl-aligned".into());
    }
    classes
}
pub(super) fn bibliography_html(bib: &Bibliography) -> String {
    let mut out = format!(
        "<ol class=\"{}\">",
        bib_classes(bib.csl.as_ref().unwrap()).join(" ")
    );
    for r in &bib.references {
        out.push_str(&format!("<li id=\"{}\">", r.anchor));
        if let Some(first) = &r.first_field {
            out.push_str(&format!(
                "<span class=\"csl-first-field\">{}</span>",
                html(first, "")
            ));
        }
        out.push_str(&format!(
            "<span class=\"csl-entry-content\">{}</span></li>",
            html(r.formatted.as_ref().unwrap(), "")
        ));
    }
    out.push_str("</ol>");
    out
}
pub(super) fn bibliography_tree(bib: &Bibliography) -> Value {
    fn el(tag: &str, props: Value, children: Vec<Value>) -> Value {
        serde_json::json!({"type":"element","tagName":tag,"properties":props,"children":children})
    }
    el(
        "ol",
        serde_json::json!({"className":bib_classes(bib.csl.as_ref().unwrap())}),
        bib.references
            .iter()
            .map(|r| {
                let mut children = vec![];
                if let Some(first) = &r.first_field {
                    children.push(el(
                        "span",
                        serde_json::json!({"className":["csl-first-field"]}),
                        tree(first),
                    ));
                }
                children.push(el(
                    "span",
                    serde_json::json!({"className":["csl-entry-content"]}),
                    tree(r.formatted.as_ref().unwrap()),
                ));
                el("li", serde_json::json!({"id":r.anchor}), children)
            })
            .collect(),
    )
}
pub(crate) fn bibliography_latex(
    bib: &Bibliography,
    page: usize,
    tex: fn(&str) -> String,
    label: fn(usize, &str) -> String,
) -> String {
    let c = bib.csl.as_ref().unwrap();
    let mut out = String::from("{\\newdimen\\zelcsllabelwidth\\zelcsllabelwidth=0pt\n");
    for r in &bib.references {
        if let Some(first) = &r.first_field {
            out.push_str(&format!("\\setbox0=\\hbox{{{}}}\\ifdim\\wd0>\\zelcsllabelwidth\\zelcsllabelwidth=\\wd0\\fi\n",latex(first,Some(page),tex,label)));
        }
    }
    out.push_str("\\advance\\zelcsllabelwidth by .5em\\ifdim\\zelcsllabelwidth>.25\\linewidth\\zelcsllabelwidth=.25\\linewidth\\fi\n");
    for r in &bib.references {
        out.push_str(&format!("\\par\\addvspace{{{}\\baselineskip}}\\hypertarget{{{}}}{{}}\n{{\\baselineskip={}\\baselineskip ",c.entry_spacing,label(page,&r.anchor),c.line_spacing));
        if c.second_field_align == Some("flush") {
            out.push_str("\\hangindent=\\zelcsllabelwidth\\hangafter=1 ");
        } else if c.hanging_indent {
            out.push_str("\\hangindent=2em\\hangafter=1 ");
        }
        out.push_str("\\noindent ");
        if let Some(first) = &r.first_field {
            let content = latex(first, Some(page), tex, label);
            if c.second_field_align == Some("margin") {
                out.push_str(&format!("\\llap{{{content}\\hspace{{.5em}}}}"));
            } else {
                out.push_str(&format!("\\makebox[\\zelcsllabelwidth][l]{{{content}}}"));
            }
        }
        out.push_str(&latex(
            r.formatted.as_ref().unwrap(),
            Some(page),
            tex,
            label,
        ));
        out.push_str("\\par}\n");
    }
    out.push('}');
    out
}
