//! Maintainer-only export of the real hosted document bridge for renderer tests.
#[path = "support/font_assets.rs"]
mod font_assets;
use camino::Utf8Path;
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args = std::env::args().skip(1).collect::<Vec<_>>();
    if args.len() != 2 {
        return Err("usage: hosted_probe_inputs SITE NEW_OUTPUT_DIRECTORY".into());
    }
    if Utf8Path::new(&args[1]).exists() {
        return Err("output must not exist".into());
    }
    let source = zellij_core::site::SiteInput::from(args[0].as_str());
    let fonts = font_assets::load(&source, false)?;
    zellij_docs::adapt_hosted_with_options(
        source,
        Utf8Path::new(&args[1]),
        zellij_docs::BuildOptions {
            fonts: Some(&fonts),
            ..Default::default()
        },
    )?;
    Ok(())
}
