//! Turning somebody else's documentation into a Zellij content folder.
//!
//! Every format goes through the same pipeline — **detect, parse into an
//! intermediate, emit, validate, report** — and differs only in the parse. That
//! is what keeps the emitting written once instead of once per tool, and it is
//! where "MkDocs nav" and "VitePress sidebar" become the same thing.
//!
//! A converter is registered by existing rather than by being listed anywhere,
//! so adding one touches no file that is not about that format.

mod assets;
pub use assets::{AssetBaseUrl, AssetPolicy, LinkedAsset};

pub mod docusaurus;
pub mod emit;
mod fences;
mod frontmatter;
mod headings;
pub mod hugo;
pub mod jekyll;
pub mod material;
pub mod mdx;
pub mod mkdocs;
pub mod model;
mod references;
mod source_urls;
pub mod sphinx;
pub mod vitepress;

use camino::{Utf8Path, Utf8PathBuf};

/// Local configuration and include files may be outside normal page discovery.
/// Check the file type before opening, and enforce the byte bound on the read
/// too. Callers check ancestor paths and supply their format's error prefix.
fn read_local_text(
    path: &Utf8Path,
    limit: usize,
    invalid: impl Fn(String) -> zellij_core::Error,
) -> zellij_core::Result<String> {
    use std::io::Read;

    let meta = std::fs::symlink_metadata(path).map_err(|e| invalid(format!("{path}: {e}")))?;
    if !meta.is_file() || zellij_core::site::is_link(&meta) {
        return Err(invalid(format!("{path}: expected a regular file")));
    }
    if meta.len() > limit as u64 {
        return Err(invalid(format!("{path}: import byte limit exceeded")));
    }
    let mut raw = String::new();
    std::fs::File::open(path)
        .and_then(|file| {
            file.take((limit as u64).saturating_add(1))
                .read_to_string(&mut raw)
        })
        .map_err(|e| invalid(format!("{path}: cannot read UTF-8 text: {e}")))?;
    if raw.len() > limit || raw.contains('\0') {
        return Err(invalid(format!(
            "{path}: expected UTF-8 text within the import byte limit"
        )));
    }
    Ok(raw)
}

// Keep document discovery, emitted slugs, extensionless links and asset
// exclusion consistent. MkDocs accepts all of these except MDX.
const MARKDOWN_EXTENSIONS: &[&str] = &["md", "mdx", "markdown", "mdown", "mkdn", "mkd"];

fn is_markdown(path: &Utf8Path) -> bool {
    path.extension().is_some_and(|ext| {
        MARKDOWN_EXTENSIONS
            .iter()
            .any(|known| ext.eq_ignore_ascii_case(known))
    })
}

/// How strongly a source looks like a given format.
///
/// A converter that found its own config file is certain. One inferring from
/// the shape of a folder is not, and the difference decides whether the CLI
/// proceeds or asks — guessing between two plausible formats produces a
/// conversion that is wrong in ways nobody notices until much later.
#[derive(Debug, Clone, Copy, PartialEq, PartialOrd)]
pub struct Confidence(pub f32);

impl Confidence {
    pub const NONE: Self = Self(0.0);
    /// Found the format's own configuration file.
    pub const CERTAIN: Self = Self(1.0);
    /// Inferred from folder layout alone.
    pub const LIKELY: Self = Self(0.6);
}

/// A file the conversion will write.
#[derive(Debug, Clone)]
pub struct OutputFile {
    /// Relative to the destination content folder.
    pub path: Utf8PathBuf,
    pub body: String,
}

/// Referenced bytes, read and checked before any destination is written.
#[derive(Debug, Clone)]
pub struct OutputAsset {
    pub path: Utf8PathBuf,
    pub body: Vec<u8>,
}

/// Something in the source that has no Zellij equivalent.
///
/// Reported rather than discarded. A converter that silently drops a page is
/// worse than one that refuses: the author has no way to know what is missing
/// until a reader tells them.
#[derive(Debug, Clone)]
pub struct Unmapped {
    pub source: Utf8PathBuf,
    pub reason: String,
}

/// The whole result of a conversion, held in memory.
///
/// Nothing is written until every part has succeeded, so a failure halfway
/// through leaves no half-built folder for someone to mistake for a finished
/// one.
#[derive(Debug, Default)]
pub struct Conversion {
    pub files: Vec<OutputFile>,
    pub assets: Vec<OutputAsset>,
    pub linked_assets: Vec<LinkedAsset>,
    pub unmapped: Vec<Unmapped>,
    pub notes: Vec<String>,
}

#[derive(Debug, Clone, Default)]
pub struct ConvertOptions {
    pub assets: AssetPolicy,
}

pub trait Converter: Send + Sync {
    /// Stable identifier, and what `--from` accepts.
    fn id(&self) -> &'static str;

    /// What to call this format when talking to a person.
    fn label(&self) -> &'static str;

    fn detect(&self, source: &Utf8Path) -> Confidence;

    fn convert(
        &self,
        source: &Utf8Path,
        options: &ConvertOptions,
    ) -> zellij_core::Result<Conversion>;
}

inventory::collect!(&'static dyn Converter);

/// Every registered converter.
pub fn all() -> impl Iterator<Item = &'static dyn Converter> {
    inventory::iter::<&'static dyn Converter>().copied()
}

/// The converters that recognise this source, most confident first.
pub fn detect(source: &Utf8Path) -> Vec<(&'static dyn Converter, Confidence)> {
    let mut found: Vec<_> = all()
        .map(|converter| (converter, converter.detect(source)))
        .filter(|(_, confidence)| *confidence > Confidence::NONE)
        .collect();

    found.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
    found
}
