//! Selected, verified font bytes. The publication library never downloads fonts.
use camino::Utf8PathBuf;
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet};
use zellij_core::{
    Error, Result,
    fonts::{Family, Typography},
    pdf::{Font, Settings},
    site::SiteInput,
};

fn invalid(message: impl std::fmt::Display) -> Error {
    Error::InvalidArgument(format!("book fonts: {message}"))
}

#[derive(Default, Debug)]
pub struct Assets(BTreeMap<Family, BTreeMap<String, Vec<u8>>>);
impl Assets {
    /// Inventory and every byte must match the catalog bound into this CLI.
    pub fn insert(&mut self, family: Family, files: BTreeMap<String, Vec<u8>>) -> Result<()> {
        let pack = family.pack();
        if files.len() != pack.files.len() {
            return Err(invalid(format!(
                "{} has an unexpected file inventory",
                family.id()
            )));
        }
        for record in &pack.files {
            let bytes = files
                .get(&record.name)
                .ok_or_else(|| invalid("missing selected font file"))?;
            if bytes.len() as u64 != record.bytes
                || format!("{:x}", Sha256::digest(bytes)) != record.sha256
            {
                return Err(invalid(format!(
                    "{}: {} failed checksum verification",
                    family.id(),
                    record.name
                )));
            }
        }
        self.0.insert(family, files);
        Ok(())
    }
    pub fn files(&self, family: Family) -> Result<&BTreeMap<String, Vec<u8>>> {
        self.0.get(&family).ok_or_else(|| {
            invalid(format!(
                "{} is not prepared; build with zel to acquire the verified font pack",
                family.id()
            ))
        })
    }
}

/// Print-only overrides take precedence over coordinated book roles.
pub(crate) fn print_roles(t: &Typography, settings: &Settings) -> [Option<Font>; 3] {
    let style = settings.style.as_ref();
    [
        style
            .and_then(|s| s.body_font)
            .or(t.body.map(Font::from_family)),
        style
            .and_then(|s| s.title_font)
            .or(t.heading.map(Font::from_family)),
        style
            .and_then(|s| s.code_font)
            .or(t.code.map(Font::from_family)),
    ]
}

pub fn requested(source: &SiteInput, print: bool) -> Result<BTreeSet<Family>> {
    let site = zellij_core::site::Site::load(source)?;
    let config = crate::config::Config::load(site.portable)?;
    let Some(book) = config.book else {
        return Ok(BTreeSet::new());
    };
    if print {
        crate::print_language::Language::resolve(&book, &site.pdf)?;
    }
    Ok(selected(&book.typography, &site.pdf, print))
}

pub(crate) fn selected(t: &Typography, settings: &Settings, print: bool) -> BTreeSet<Family> {
    let mut families: BTreeSet<_> = t.families().collect();
    if print {
        families.extend(
            print_roles(t, settings)
                .into_iter()
                .flatten()
                .filter_map(Font::download),
        );
    }
    families
}

pub(crate) fn require(
    t: &Typography,
    settings: &Settings,
    print: bool,
    assets: Option<&Assets>,
) -> Result<()> {
    for family in selected(t, settings, print) {
        assets
            .ok_or_else(|| {
                invalid("selected font packs are not prepared; build with zel to download them")
            })?
            .files(family)?;
    }
    Ok(())
}

pub(crate) fn web_files(
    t: &Typography,
    assets: Option<&Assets>,
    prefix: &str,
) -> Result<BTreeMap<Utf8PathBuf, Vec<u8>>> {
    let mut files = BTreeMap::new();
    if t.is_empty() {
        return Ok(files);
    }
    let mut css = String::from(
        "/* Original, checksum-pinned book fonts. See each family's LICENSE.txt. */\n",
    );
    for family in t.families().collect::<BTreeSet<_>>() {
        let p = family.pack();
        css.push_str(&format!(
            "/* {} {} {} */\n",
            family.id(),
            p.version,
            p.sha256
        ));
        if let Some(assets) = assets {
            for (name, bytes) in assets.files(family)? {
                files.insert(
                    format!("{prefix}/{}/{name}", family.id()).into(),
                    bytes.clone(),
                );
            }
        }
        for face in &p.files {
            if let Some(weight) = face.weight {
                css.push_str(&format!("@font-face{{font-family:'{}';src:url('./{}/{}') format('opentype');font-weight:{};font-style:{};font-display:swap;}}\n", p.name, family.id(), face.name, weight, if face.italic {"italic"} else {"normal"}));
            }
        }
    }
    // Match the edition stylesheet's specificity without enabling its layout for
    // classic books. Explicit heading/code choices override inherited body faces.
    for (role, family) in [("body", t.body), ("heading", t.heading), ("code", t.code)] {
        let Some(family) = family else { continue };
        let selector = match role {
            "body" => ".zellij-book-typography.zellij-book-typography",
            "heading" => {
                ".zellij-book-typography.zellij-book-typography :is(h1,h2,h3,h4,h5,h6,.book-number,.book-part,.zellij-statement-head)"
            }
            _ => ".zellij-book-typography.zellij-book-typography :is(pre,code,kbd,samp)",
        };
        css.push_str(&format!(
            "{selector}{{font-family:'{}',{};font-synthesis:none;}}\n",
            family.pack().name,
            if role == "code" { "monospace" } else { "serif" }
        ));
    }
    // These are publication paths, not host filesystem paths.
    files.insert(format!("{prefix}/fonts.css").into(), css.into_bytes());
    Ok(files)
}

pub(crate) fn tex(family: Family) -> String {
    let pack = family.pack();
    let face = |weight, italic| {
        pack.files
            .iter()
            .find(|f| f.weight == Some(weight) && f.italic == italic)
            .expect("six-face font catalog")
            .name
            .as_str()
    };
    format!(
        "\\newfontfamily{}[Path=fonts/{}/,Renderer=HarfBuzz,NFSSFamily={},FontFace={{l}}{{n}}{{{}}},FontFace={{l}}{{it}}{{{}}},UprightFont={},BoldFont={},ItalicFont={},BoldItalicFont={}]{{{}}}\n",
        family.latex(),
        family.id(),
        family.latex_family(),
        face(300, false),
        face(300, true),
        face(400, false),
        face(700, false),
        face(400, true),
        face(700, true),
        face(400, false)
    )
}
