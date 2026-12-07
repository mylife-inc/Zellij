//! Native BibTeX input. Keep the original bytes for revision identity; normalize
//! only the fields consumed by the existing numeric presentation.
use super::{identifier, invalid};
use biblatex::{
    Bibliography, ChunksExt, DateValue, Datetime, Entry, EntryType, Field, PermissiveType,
    RawBibliography, RawChunk, RetrievalError, Spanned, Type,
};
use serde_json::{Value, json};
use std::collections::{BTreeMap, BTreeSet};
use zellij_core::Result;

const DEPTH: usize = 32;
const FIELD_BUDGET: usize = 64 * 1024;
const CATALOG_BUDGET: usize = 16 * 1024 * 1024;
const REFERENCE_BUDGET: usize = 100_000;
const INHERITANCE_BUDGET: usize = 64 * 1024 * 1024;

fn problem(message: impl std::fmt::Display) -> zellij_core::Error {
    invalid(format!("BibTeX: {message}"))
}
fn budget(field: &Field<'_>) -> usize {
    field
        .iter()
        .map(|c| match &c.v {
            RawChunk::Normal(s) | RawChunk::Abbreviation(s) => s.len() + 64,
        })
        .sum()
}
fn literal_depth(s: &str) -> Result<()> {
    let mut depth = 0_usize;
    let mut chars = s.chars();
    while let Some(c) = chars.next() {
        match c {
            '\\' => {
                chars.next();
            }
            '{' => {
                depth += 1;
                if depth > DEPTH {
                    return Err(problem("field brace/TeX nesting exceeds 32 levels"));
                }
            }
            '}' => depth = depth.saturating_sub(1),
            _ => {}
        }
    }
    Ok(())
}
// Expand strings ourselves: upstream recursively expands macros and reference
// graphs without cycle/expansion limits. Names are case-insensitive in BibTeX.
struct Strings<'a> {
    definitions: BTreeMap<String, Field<'a>>,
    active: BTreeSet<String>,
    cache: BTreeMap<String, (Field<'a>, usize)>,
    used: usize,
}
impl<'a> Strings<'a> {
    fn expand(&mut self, input: &Field<'a>, depth: usize) -> Result<(Field<'a>, usize)> {
        if depth > DEPTH {
            return Err(problem("string macro nesting exceeds 32 levels"));
        }
        let mut out = vec![];
        let mut height = 0;
        let mut size = 0;
        for chunk in input {
            let (pieces, child_height) = match &chunk.v {
                RawChunk::Normal(s) => {
                    literal_depth(s)?;
                    (vec![chunk.clone()], 0)
                }
                RawChunk::Abbreviation(name) => self.named(name, chunk.span.clone(), depth + 1)?,
            };
            size += budget(&pieces);
            if size > FIELD_BUDGET {
                return Err(problem("expanded field exceeds 64 KiB parsing budget"));
            }
            height = height.max(child_height);
            out.extend(pieces);
        }
        Ok((out, height))
    }
    fn named(
        &mut self,
        name: &str,
        span: std::ops::Range<usize>,
        depth: usize,
    ) -> Result<(Field<'a>, usize)> {
        if depth > DEPTH {
            return Err(problem("string macro nesting exceeds 32 levels"));
        }
        let key = name.to_ascii_lowercase();
        if self.active.contains(&key) {
            return Err(problem(format!("cyclic string macro {name:?}")));
        }
        if let Some((value, height)) = self.cache.get(&key) {
            if depth + height > DEPTH {
                return Err(problem("string macro nesting exceeds 32 levels"));
            }
            return Ok((value.clone(), height + 1));
        }
        let Some(input) = self.definitions.get(&key).cloned() else {
            let month = match key.as_str() {
                "jan" => "1",
                "feb" => "2",
                "mar" => "3",
                "apr" => "4",
                "may" => "5",
                "jun" => "6",
                "jul" => "7",
                "aug" => "8",
                "sep" | "sept" => "9",
                "oct" => "10",
                "nov" => "11",
                "dec" => "12",
                _ => return Err(problem(format!("undefined string macro {name:?}"))),
            };
            return Ok((vec![Spanned::new(RawChunk::Normal(month), span)], 1));
        };
        self.active.insert(key.clone());
        let (value, height) = self.expand(&input, depth)?;
        self.active.remove(&key);
        self.charge(&value)?;
        self.cache.insert(key, (value.clone(), height));
        Ok((value, height + 1))
    }
    fn charge(&mut self, field: &Field<'_>) -> Result<()> {
        self.used += budget(field);
        if self.used > CATALOG_BUDGET {
            return Err(problem("expanded catalog exceeds 16 MiB parsing budget"));
        }
        Ok(())
    }
}

// Include repeated paths in the work budget: an acyclic diamond can still make
// the upstream recursive resolver expand exponentially. Memoize graph costs.
fn reference_cost(
    key: &str,
    graph: &BTreeMap<String, (Vec<String>, usize)>,
    active: &mut BTreeSet<String>,
    cache: &mut BTreeMap<String, (usize, usize, usize)>,
    depth: usize,
) -> Result<(usize, usize, usize)> {
    if depth > DEPTH {
        return Err(problem("crossref/xdata nesting exceeds 32 levels"));
    }
    if active.contains(key) {
        return Err(problem(format!("cyclic crossref/xdata at {key:?}")));
    }
    if let Some(&(cost, height, bytes)) = cache.get(key) {
        if depth + height > DEPTH {
            return Err(problem("crossref/xdata nesting exceeds 32 levels"));
        }
        return Ok((cost, height, bytes));
    }
    let (parents, own_bytes) = graph
        .get(key)
        .ok_or_else(|| problem(format!("undefined crossref/xdata key {key:?}")))?;
    active.insert(key.into());
    let mut cost = 1;
    let mut bytes = *own_bytes;
    let mut height = 0;
    for parent in parents {
        let (n, h, b) = reference_cost(parent, graph, active, cache, depth + 1)?;
        cost += n;
        bytes += b;
        if bytes > INHERITANCE_BUDGET {
            return Err(problem(
                "crossref/xdata expansion exceeds 64 MiB parsing budget",
            ));
        }
        height = height.max(h + 1);
        if cost > REFERENCE_BUDGET {
            return Err(problem("crossref/xdata expansion exceeds 100000 visits"));
        }
    }
    active.remove(key);
    cache.insert(key.into(), (cost, height, bytes));
    Ok((cost, height, bytes))
}

pub(super) fn parsed(bytes: &[u8]) -> Result<Bibliography> {
    let text =
        std::str::from_utf8(bytes).map_err(|e| problem(format!("catalog must be UTF-8: {e}")))?;
    let mut raw = RawBibliography::parse(text.trim_start_matches('\u{feff}')).map_err(problem)?;
    if !raw.preamble.is_empty() {
        return Err(problem(
            "@preamble is not supported; replace TeX macro definitions with Unicode text",
        ));
    }
    if raw.entries.is_empty() || raw.entries.len() > 10000 || raw.abbreviations.len() > 10000 {
        return Err(problem(
            "catalog needs 1–10000 entries and at most 10000 string macros",
        ));
    }
    let mut strings = Strings {
        definitions: BTreeMap::new(),
        active: BTreeSet::new(),
        cache: BTreeMap::new(),
        used: 0,
    };
    for pair in std::mem::take(&mut raw.abbreviations) {
        if strings
            .definitions
            .insert(pair.key.v.to_ascii_lowercase(), pair.value.v)
            .is_some()
        {
            return Err(problem(format!("duplicate string macro {:?}", pair.key.v)));
        }
    }
    for name in strings.definitions.keys().cloned().collect::<Vec<_>>() {
        strings.named(&name, 0..0, 1)?;
    }
    let mut graph = BTreeMap::new();
    for entry in &mut raw.entries {
        let key = entry.v.key.v;
        identifier(key)?;
        if entry.v.kind.v.eq_ignore_ascii_case("set") {
            return Err(problem(format!(
                "{key}: @set entries are not supported; cite individual entries"
            )));
        }
        if entry.v.fields.len() > 256 {
            return Err(problem(format!("{key}: entry exceeds 256 fields")));
        }
        let mut fields = BTreeSet::new();
        let mut parents = vec![];
        let mut own_bytes = 1024;
        for pair in &mut entry.v.fields {
            let field = pair.key.v.to_ascii_lowercase();
            if !fields.insert(field.clone()) {
                return Err(problem(format!("{key}: duplicate field {field:?}")));
            }
            if field == "ids" {
                return Err(problem(format!(
                    "{key}: ids aliases are not supported; cite the entry key"
                )));
            }
            let (expanded, _) = strings.expand(&pair.value.v, 0)?;
            strings.charge(&expanded)?;
            own_bytes += budget(&expanded);
            pair.value.v = expanded;
            if matches!(field.as_str(), "crossref" | "xdata") {
                let value: String = pair
                    .value
                    .v
                    .iter()
                    .map(|c| match &c.v {
                        RawChunk::Normal(s) => *s,
                        RawChunk::Abbreviation(_) => unreachable!("all macros expanded"),
                    })
                    .collect();
                for parent in value.split(',') {
                    let parent = parent.trim();
                    identifier(parent).map_err(|_| problem(format!("{key}: {field} must contain plain citation keys (no TeX or nested braces)")))?;
                    parents.push(parent.to_owned());
                }
                if field == "crossref" && value.contains(',') {
                    return Err(problem(format!("{key}: crossref needs exactly one key")));
                }
                if parents.len() > 32 {
                    return Err(problem(format!(
                        "{key}: too many crossref/xdata parents (maximum 32)"
                    )));
                }
            }
        }
        if graph.insert(key.to_owned(), (parents, own_bytes)).is_some() {
            return Err(problem(format!("duplicate reference ID {key:?}")));
        }
    }
    let mut active = BTreeSet::new();
    let mut costs = BTreeMap::new();
    let mut total = 0;
    let mut total_bytes = 0;
    for key in graph.keys() {
        let (cost, _, bytes) = reference_cost(key, &graph, &mut active, &mut costs, 0)?;
        total += cost;
        total_bytes += bytes;
        if total_bytes > INHERITANCE_BUDGET {
            return Err(problem(
                "crossref/xdata expansion exceeds 64 MiB parsing budget",
            ));
        }
        if total > REFERENCE_BUDGET {
            return Err(problem("crossref/xdata expansion exceeds 100000 visits"));
        }
    }
    // The parser applies typographic --/--- substitutions even to verbatim
    // fields. Protect individual hyphens so URLs, DOI suffixes and citation
    // keys keep their exact spelling, including through inheritance.
    let protected: Vec<Vec<String>> = raw
        .entries
        .iter()
        .flat_map(|e| &e.v.fields)
        .map(|p| {
            if matches!(
                p.key.v.to_ascii_lowercase().as_str(),
                "url" | "doi" | "crossref" | "xdata"
            ) {
                p.value
                    .v
                    .iter()
                    .map(|c| match c.v {
                        RawChunk::Normal(s) => s
                            .replace("\\&", "&")
                            .replace("\\%", "%")
                            .replace("\\_", "_")
                            .replace("\\#", "#")
                            .replace('-', "{-}"),
                        RawChunk::Abbreviation(_) => unreachable!("all macros expanded"),
                    })
                    .collect()
            } else {
                vec![]
            }
        })
        .collect();
    for (pair, values) in raw
        .entries
        .iter_mut()
        .flat_map(|e| &mut e.v.fields)
        .zip(&protected)
    {
        for (chunk, value) in pair.value.v.iter_mut().zip(values) {
            chunk.v = RawChunk::Normal(value);
        }
    }
    Bibliography::from_raw(raw).map_err(problem)
}
fn optional<T>(value: std::result::Result<T, RetrievalError>) -> Result<Option<T>> {
    match value {
        Ok(v) => Ok(Some(v)),
        Err(RetrievalError::Missing(_)) => Ok(None),
        Err(e) => Err(problem(e)),
    }
}
fn text(entry: &Entry, fields: &[&str]) -> Option<String> {
    fields
        .iter()
        .find_map(|field| entry.get(field).map(ChunksExt::format_verbatim))
}
fn date_parts(d: Datetime) -> Vec<i32> {
    let mut parts = vec![if d.year > 0 { d.year } else { d.year - 1 }];
    if let Some(m) = d.month {
        parts.push(i32::from(m) + 1);
    }
    if let Some(day) = d.day {
        parts.push(i32::from(day) + 1);
    }
    parts
}
fn value(entry: &Entry) -> Result<Value> {
    let mut result = json!({"id":entry.key, "type":entry.entry_type.to_string()});
    let map = result.as_object_mut().unwrap();
    for (key, fields) in [
        ("title", &["title"][..]),
        (
            "container-title",
            &["journaltitle", "journal", "booktitle"][..],
        ),
        (
            "publisher",
            &["publisher", "institution", "school", "organization"][..],
        ),
        ("publisher-place", &["location", "address"][..]),
        ("volume", &["volume"][..]),
        ("issue", &["number", "issue"][..]),
        ("page", &["pages"][..]),
        ("DOI", &["doi"][..]),
        ("URL", &["url"][..]),
    ] {
        if let Some(value) = text(entry, fields) {
            map.insert(key.into(), value.into());
        }
    }
    if let Some(authors) = optional(entry.author())? {
        let authors = authors
            .into_iter()
            .map(|p| {
                let mut name = json!({"family":p.name});
                for (key, value) in [
                    ("given", p.given_name),
                    ("non-dropping-particle", p.prefix),
                    ("suffix", p.suffix),
                ] {
                    if !value.is_empty() {
                        name[key] = value.into();
                    }
                }
                name
            })
            .collect::<Vec<_>>();
        map.insert("author".into(), authors.into());
    }
    if let Some(date) = optional(entry.date())? {
        let literal = || json!({"literal":date.to_chunks().format_verbatim()});
        let issued = match &date {
            PermissiveType::Typed(d) if !d.approximate && !d.uncertain => match d.value {
                DateValue::At(d) if d.time.is_none() => json!({"date-parts":[date_parts(d)]}),
                DateValue::Between(a, b) if a.time.is_none() && b.time.is_none() => {
                    json!({"date-parts":[date_parts(a),date_parts(b)]})
                }
                _ => literal(),
            },
            _ => literal(),
        };
        map.insert("issued".into(), issued);
    }
    Ok(result)
}
pub(super) fn read(bytes: &[u8]) -> Result<Vec<Value>> {
    let bibliography = parsed(bytes)?;
    let values = bibliography
        .iter()
        .filter(|e| e.entry_type != EntryType::XData)
        .map(|e| value(e).map_err(|error| problem(format!("{}: {error}", e.key))))
        .collect::<Result<Vec<_>>>()?;
    if values.is_empty() {
        return Err(problem("catalog must contain at least one citable entry"));
    }
    Ok(values)
}
