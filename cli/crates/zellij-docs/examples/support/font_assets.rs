//! Explicit maintainer-only input of original, hash-verified font fixtures.
use std::{collections::BTreeMap, fs, path::Path};
use zellij_core::{Result, site::SiteInput};
pub fn load(source: &SiteInput, print: bool) -> Result<zellij_docs::fonts::Assets> {
    let mut assets = zellij_docs::fonts::Assets::default();
    let requested = zellij_docs::fonts::requested(source, print)?;
    if requested.is_empty() {
        return Ok(assets);
    }
    let root = std::env::var("ZELLIJ_FONT_TEST_ROOT").map_err(|_| {
        zellij_core::Error::InvalidArgument("Font comparison needs ZELLIJ_FONT_TEST_ROOT".into())
    })?;
    for family in requested {
        let mut files = BTreeMap::new();
        for record in &family.pack().files {
            let path = Path::new(&root).join(family.id()).join(&record.name);
            let meta = fs::symlink_metadata(&path)?;
            if !meta.is_file() || zellij_core::site::is_link(&meta) || meta.len() != record.bytes {
                return Err(zellij_core::Error::InvalidArgument(
                    "Invalid font test input".into(),
                ));
            }
            files.insert(record.name.clone(), fs::read(path)?);
        }
        assets.insert(family, files)?;
    }
    Ok(assets)
}
