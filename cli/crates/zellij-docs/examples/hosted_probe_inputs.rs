//! Maintainer-only export of the real hosted document bridge for renderer tests.
use camino::Utf8Path;
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args = std::env::args().skip(1).collect::<Vec<_>>();
    if args.len() != 2 {
        return Err("usage: hosted_probe_inputs SITE NEW_OUTPUT_DIRECTORY".into());
    }
    if Utf8Path::new(&args[1]).exists() {
        return Err("output must not exist".into());
    }
    zellij_docs::adapt_hosted(Utf8Path::new(&args[0]), Utf8Path::new(&args[1]))?;
    Ok(())
}
