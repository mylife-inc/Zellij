//! Immutable original font identities. No network access or installed-font lookup.
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "kebab-case")]
pub enum Family {
    SourceSerif,
    Cormorant,
    PlexSans,
    PlexMono,
}
impl Family {
    pub fn id(self) -> &'static str {
        match self {
            Self::SourceSerif => "source-serif",
            Self::Cormorant => "cormorant",
            Self::PlexSans => "plex-sans",
            Self::PlexMono => "plex-mono",
        }
    }
    pub fn pack(self) -> &'static Pack {
        catalog()
            .families
            .iter()
            .find(|p| p.id == self)
            .expect("built-in font catalog")
    }
    pub fn latex_family(self) -> &'static str {
        match self {
            Self::SourceSerif => "zelSourceSerif",
            Self::Cormorant => "zelCormorant",
            Self::PlexSans => "zelPlexSans",
            Self::PlexMono => "zelPlexMono",
        }
    }
    pub fn latex(self) -> &'static str {
        match self {
            Self::SourceSerif => "\\zelsourceserif",
            Self::Cormorant => "\\zelcormorant",
            Self::PlexSans => "\\zelplexsans",
            Self::PlexMono => "\\zelplexmono",
        }
    }
}

#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(default, deny_unknown_fields)]
pub struct Typography {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub body: Option<Family>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heading: Option<Family>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub code: Option<Family>,
}
impl Typography {
    pub fn families(&self) -> impl Iterator<Item = Family> + '_ {
        [self.body, self.heading, self.code].into_iter().flatten()
    }
    pub fn is_empty(&self) -> bool {
        self.families().next().is_none()
    }
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Catalog {
    pub format: u32,
    pub release: String,
    pub families: Vec<Pack>,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Pack {
    pub id: Family,
    pub name: String,
    pub version: String,
    pub archive: String,
    pub bytes: u64,
    pub sha256: String,
    pub upstream: Upstream,
    pub files: Vec<Face>,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Upstream {
    pub url: String,
    pub bytes: u64,
    pub sha256: String,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Face {
    pub name: String,
    pub member: String,
    pub bytes: u64,
    pub sha256: String,
    pub weight: Option<u16>,
    #[serde(default)]
    pub italic: bool,
    #[serde(default)]
    pub small_caps: bool,
}
pub fn catalog() -> &'static Catalog {
    static CATALOG: OnceLock<Catalog> = OnceLock::new();
    CATALOG.get_or_init(|| {
        serde_json::from_str(include_str!("../assets/font-catalog.json"))
            .expect("built-in font catalog")
    })
}
