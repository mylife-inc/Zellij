use camino::Utf8Path;
use std::fs;
use zellij_core::site::SiteInput;
use zellij_docs::{BuildOptions, build, check, fonts, pdf};

#[test]
fn font_choices_validate_without_downloads_and_missing_assets_preserve_output() {
    let temp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(temp.path()).unwrap();
    fs::create_dir(root.join("content")).unwrap();
    fs::write(root.join("content/one.md"), "# A chapter\n\nA paragraph.\n").unwrap();
    let base = "version: 1\nrenderer: portable\nbook:\n  version: 1\n  title: Font choices\n  authors: [Author]\n  chapters: [{id: first, source: one.md}]\n";
    fs::write(root.join("zel.yaml"), base).unwrap();
    build(root, &root.join("site"), BuildOptions::default()).unwrap();
    let original = fs::read(root.join("site/one.html")).unwrap();
    let publication = fs::read(root.join("site/_zellij/book.json")).unwrap();
    fs::write(root.join("zel.yaml"), format!("{base}  typography: {{}}\n")).unwrap();
    build(root, &root.join("site"), BuildOptions::default()).unwrap();
    assert_eq!(original, fs::read(root.join("site/one.html")).unwrap());
    assert_eq!(
        publication,
        fs::read(root.join("site/_zellij/book.json")).unwrap()
    );
    for family in ["source-serif", "cormorant", "plex-sans", "plex-mono"] {
        fs::write(
            root.join("zel.yaml"),
            format!(
                "{base}  typography: {{body: {family}, heading: cormorant, code: plex-mono}}\n"
            ),
        )
        .unwrap();
        let report = check(root, false);
        assert!(report.ok, "{:?}", report.diagnostics);
        pdf::check(&SiteInput::from(root)).unwrap();
        assert!(!fonts::requested(&root.into(), false).unwrap().is_empty());
        let error = build(root, &root.join("site"), BuildOptions::default())
            .err()
            .unwrap()
            .to_string();
        assert!(error.contains("not prepared"), "{error}");
        assert_eq!(original, fs::read(root.join("site/one.html")).unwrap());
    }
    for choices in [
        "{body: NotAFont}",
        "{body: '../my-font.ttf'}",
        "{heading: true}",
        "{unknown: cormorant}",
    ] {
        fs::write(
            root.join("zel.yaml"),
            format!("{base}  typography: {choices}\n"),
        )
        .unwrap();
        assert!(!check(root, false).ok, "{choices}");
    }
    let rtl = base.replace("  authors:", "  language: ar\n  direction: rtl\n  authors:");
    fs::write(
        root.join("zel.yaml"),
        format!("{rtl}  typography: {{body: source-serif}}\n"),
    )
    .unwrap();
    assert!(
        fonts::requested(&root.into(), false)
            .unwrap_err()
            .to_string()
            .contains("Arabic/RTL")
    );
    fs::write(
        root.join("zel.yaml"),
        format!("{rtl}pdf: {{style: {{code-font: plex-mono}}}}\n"),
    )
    .unwrap();
    assert!(
        pdf::check(&root.into())
            .unwrap_err()
            .to_string()
            .contains("Arabic")
    );
}

#[test]
fn font_data_must_match_the_pinned_inventory() {
    use std::collections::BTreeMap;
    use zellij_core::fonts::Family;
    let mut assets = fonts::Assets::default();
    assert!(assets.insert(Family::PlexMono, BTreeMap::new()).is_err());
    let wrong = Family::PlexMono
        .pack()
        .files
        .iter()
        .map(|f| (f.name.clone(), vec![0; f.bytes as usize]))
        .collect();
    assert!(
        assets
            .insert(Family::PlexMono, wrong)
            .unwrap_err()
            .to_string()
            .contains("checksum")
    );
    assert!(assets.files(Family::PlexMono).is_err());
}
