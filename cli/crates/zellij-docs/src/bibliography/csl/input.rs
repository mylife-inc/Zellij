//! Bounded, local-only CSL inputs. Nothing here follows a style/locale URL.
use super::*;
use hayagriva::citationberg::{IndependentStyle, Locale, LocaleCode, LocaleFile, Style};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Clone, Debug)]
pub(crate) struct Inputs {
    pub style: IndependentStyle,
    pub locales: Vec<Locale>,
    pub locale: LocaleCode,
    pub bytes: BTreeMap<String, Vec<u8>>,
    pub work: usize,
}
fn read(root: &Utf8Path, name: &str) -> Result<Vec<u8>> {
    let rel = Utf8Path::new(name);
    crate::portable_path(rel)?;
    if name.split('/').any(crate::ignored_name) || rel.starts_with("_zellij") {
        return Err(invalid("CSL inputs must be outside hidden/generated paths"));
    }
    let path = crate::config::regular(root, rel)?;
    if std::fs::metadata(&path)?.len() > 1024 * 1024 {
        return Err(invalid("CSL input exceeds 1 MiB"));
    }
    Ok(std::fs::read(path)?)
}
/// Validate before recursive XML deserialization or macro lookup. roxmltree's
/// default rejects DTDs, including entity declarations; it never fetches them.
fn xml(bytes: &[u8], root_name: &str) -> Result<usize> {
    let text =
        std::str::from_utf8(bytes).map_err(|e| invalid(format!("CSL input must be UTF-8: {e}")))?;
    let doc = roxmltree::Document::parse(text).map_err(|e| invalid(format!("CSL XML: {e}")))?;
    let root = doc.root_element();
    if root.tag_name().name() != root_name
        || root.tag_name().namespace() != Some("http://purl.org/net/xbiblio/csl")
    {
        return Err(invalid(format!(
            "expected a CSL {root_name} root in the CSL namespace"
        )));
    }
    let mut count = 0_usize;
    let mut macros = BTreeMap::<String, (usize, Vec<String>)>::new();
    for node in doc.descendants() {
        count += 1;
        if count > 20000 || node.ancestors().take(66).count() > 64 {
            return Err(invalid("CSL XML exceeds 20000 nodes or 64 nesting levels"));
        }
        if node.is_element()
            && node.tag_name().namespace() != Some("http://purl.org/net/xbiblio/csl")
        {
            return Err(invalid(
                "foreign XML elements are not supported in CSL inputs",
            ));
        }
        if node.attributes().len() > 64 {
            return Err(invalid("CSL element exceeds 64 attributes"));
        }
        for attr in node.attributes() {
            if attr.value().len() > 16384 {
                return Err(invalid("CSL attribute exceeds 16384 bytes"));
            }
            if matches!(attr.name(), "line-spacing" | "entry-spacing") {
                let n: u8 = attr
                    .value()
                    .parse()
                    .map_err(|_| invalid("CSL spacing must be an integer from 0 to 8"))?;
                if n > 8 || (attr.name() == "line-spacing" && n == 0) {
                    return Err(invalid(
                        "CSL line-spacing supports 1–8; entry-spacing supports 0–8",
                    ));
                }
            }
        }
        if node.is_element() && node.tag_name().name() == "macro" {
            let name = node
                .attribute("name")
                .filter(|s| !s.is_empty())
                .ok_or_else(|| invalid("CSL macro needs a name"))?;
            let refs = node
                .descendants()
                .filter_map(|n| n.attribute("macro").map(str::to_owned))
                .collect();
            if macros
                .insert(name.into(), (node.descendants().count(), refs))
                .is_some()
            {
                return Err(invalid(format!("duplicate CSL macro {name:?}")));
            }
        }
    }
    fn cost(
        name: &str,
        macros: &BTreeMap<String, (usize, Vec<String>)>,
        active: &mut BTreeSet<String>,
        cache: &mut BTreeMap<String, (usize, usize)>,
        depth: usize,
    ) -> Result<(usize, usize)> {
        if depth > 32 || !active.insert(name.into()) {
            return Err(invalid("cyclic CSL macros or macro depth exceeds 32"));
        }
        if let Some(&(n, h)) = cache.get(name) {
            active.remove(name);
            if depth + h > 32 {
                return Err(invalid("CSL macro depth exceeds 32"));
            }
            return Ok((n, h));
        }
        let (mut n, refs) = macros
            .get(name)
            .cloned()
            .ok_or_else(|| invalid(format!("undefined CSL macro {name:?}")))?;
        let mut height = 0;
        for reference in refs {
            let (c, h) = cost(&reference, macros, active, cache, depth + 1)?;
            n = n.saturating_add(c);
            height = height.max(h + 1);
            if n > 100000 {
                return Err(invalid("CSL macro expansion exceeds 100000 nodes"));
            }
        }
        active.remove(name);
        cache.insert(name.into(), (n, height));
        Ok((n, height))
    }
    let mut cache = BTreeMap::new();
    let mut work = count;
    for name in macros.keys() {
        cost(name, &macros, &mut BTreeSet::new(), &mut cache, 1)?;
    }
    for node in doc
        .descendants()
        .filter(|n| !n.ancestors().any(|a| a.has_tag_name("macro")))
    {
        if let Some(name) = node.attribute("macro") {
            work = work.saturating_add(cost(name, &macros, &mut BTreeSet::new(), &mut cache, 1)?.0);
            if work > 100000 {
                return Err(invalid("CSL expanded style exceeds 100000 nodes"));
            }
        }
    }
    Ok(work)
}
impl Inputs {
    pub fn load(root: &Utf8Path, settings: &zellij_core::book::Bibliography) -> Result<Self> {
        let name = settings.style.as_ref().expect("custom style");
        let bytes = read(root, name)?;
        let mut work = xml(&bytes, "style").map_err(|e| invalid(format!("{name}: {e}")))?;
        let parsed = Style::from_xml(std::str::from_utf8(&bytes).unwrap())
            .map_err(|e| invalid(format!("{name}: {e}")))?;
        let mut inputs = BTreeMap::from([(name.clone(), bytes)]);
        let (style, dependent_locale) = match parsed {
            Style::Independent(style) => {
                if settings.style_parent.is_some() {
                    return Err(invalid(
                        "style-parent is only valid for a dependent CSL style",
                    ));
                }
                (style, None)
            }
            Style::Dependent(child) => {
                let parent=settings.style_parent.as_ref().ok_or_else(|| invalid("dependent CSL style requires a local bibliography.style-parent; URLs are never fetched"))?;
                let bytes = read(root, parent)?;
                work += xml(&bytes, "style").map_err(|e| invalid(format!("{parent}: {e}")))?;
                let style = IndependentStyle::from_xml(std::str::from_utf8(&bytes).unwrap())
                    .map_err(|e| invalid(format!("{parent}: expected independent parent: {e}")))?;
                if child.parent_link.href != style.info.id {
                    return Err(invalid(
                        "CSL parent ID does not match the dependent style's independent-parent link",
                    ));
                }
                inputs.insert(parent.clone(), bytes);
                (style, child.default_locale)
            }
        };
        let locale = settings
            .locale
            .as_ref()
            .map(|s| LocaleCode(s.clone()))
            .or(dependent_locale)
            .or_else(|| style.default_locale.clone())
            .unwrap_or_else(|| LocaleCode("en-US".into()));
        if !zellij_core::book::language_tag(&locale.0) {
            return Err(invalid("invalid CSL locale language tag"));
        }
        let mut locales = vec![];
        let mut seen = BTreeSet::new();
        for name in &settings.locales {
            let bytes = read(root, name)?;
            xml(&bytes, "locale").map_err(|e| invalid(format!("{name}: {e}")))?;
            let file = LocaleFile::from_xml(std::str::from_utf8(&bytes).unwrap())
                .map_err(|e| invalid(format!("{name}: {e}")))?;
            if !seen.insert(file.lang.0.to_ascii_lowercase()) {
                return Err(invalid("duplicate CSL locale language"));
            }
            locales.push(file.into());
            inputs.insert(name.clone(), bytes);
        }
        // Include the original, attributed English fallback as data, without the
        // processor's large bundled style archive.
        let fallback = include_bytes!("../../../assets/csl-locales-en-US.xml");
        if !seen.contains("en-us") {
            locales.push(
                LocaleFile::from_xml(std::str::from_utf8(fallback).unwrap())
                    .expect("pinned locale")
                    .into(),
            );
        }
        inputs.insert("@zellij/locales-en-US.xml".into(), fallback.to_vec());
        if !locale
            .0
            .split('-')
            .next()
            .is_some_and(|l| l.eq_ignore_ascii_case("en"))
            && !seen.contains(&locale.0.to_ascii_lowercase())
            && !seen.contains(locale.0.split('-').next().unwrap())
            && !style.locale.iter().any(|l| {
                l.lang
                    .as_ref()
                    .is_some_and(|s| s.0.eq_ignore_ascii_case(&locale.0))
            })
        {
            return Err(invalid(format!(
                "CSL locale {} requires a matching local locale file (bibliography.locales) or an embedded style locale",
                locale.0
            )));
        }
        Ok(Self {
            style,
            locales,
            locale,
            bytes: inputs,
            work,
        })
    }
}
