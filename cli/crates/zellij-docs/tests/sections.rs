use camino::{Utf8Path, Utf8PathBuf};
use std::{collections::BTreeSet, fs};
use zellij_core::{schema::markdown_presets, site::SiteInput};
use zellij_docs::{BuildOptions, build, check, pdf};

fn fixture() -> (tempfile::TempDir, Utf8PathBuf) {
    let temp = tempfile::tempdir().unwrap();
    let source = Utf8Path::from_path(temp.path()).unwrap().join("manuscript");
    fs::create_dir(&source).unwrap();
    (temp, source)
}

#[test]
fn published_gallery_covers_the_embedded_catalog_in_reading_order() {
    let (_temp, source) = fixture();
    let content =
        Utf8Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../docs/zellij-docs/content");
    let images = regex::Regex::new(r"assets/[\w./-]+").unwrap();
    let mut seen = BTreeSet::new();
    for entry in fs::read_dir(content.join("03-sections/gallery")).unwrap() {
        let entry = entry.unwrap().path();
        if entry.extension().is_none_or(|ext| ext != "mdx") {
            continue;
        }
        let article = fs::read_to_string(&entry).unwrap();
        let Some((_, rest)) = article.split_once("```md title=") else {
            continue;
        };
        let example = rest
            .split_once('\n')
            .unwrap()
            .1
            .split_once("\n```")
            .unwrap()
            .0;
        for line in example.lines().filter_map(|line| line.strip_prefix("::: ")) {
            seen.insert(
                line.split_whitespace()
                    .take_while(|s| !s.contains('='))
                    .collect::<Vec<_>>()
                    .join(" "),
            );
        }
        for img in images.find_iter(example) {
            let asset = img.as_str();
            if asset.ends_with(".mp4") || asset.ends_with(".vtt") {
                continue;
            }
            let path = source.join(asset);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::copy(content.join(asset), path).unwrap();
        }
        fs::write(
            source
                .join(entry.file_stem().unwrap().to_str().unwrap())
                .with_extension("md"),
            example,
        )
        .unwrap();
    }
    assert_eq!(
        seen,
        markdown_presets()
            .iter()
            .map(|p| p["name"].as_str().unwrap().to_owned())
            .collect()
    );
    let out = source.with_file_name("pages");
    let report = build(&source, &out, BuildOptions::default()).unwrap();
    assert!(report.warnings.is_empty(), "{:?}", report.warnings);
    for file in fs::read_dir(&out).unwrap() {
        let path = file.unwrap().path();
        if path.extension().is_some_and(|ext| ext == "html") {
            let html = fs::read_to_string(&path).unwrap();
            for marker in [
                ":::",
                "::actions",
                "::film",
                "::more",
                "::clip",
                "::group",
                " :: assets/",
            ] {
                assert!(!html.contains(marker), "{path:?} {marker}");
            }
        }
    }
}

#[test]
fn book_and_site_keep_all_choices_stills_links_and_units() {
    let (_temp, source) = fixture();
    fs::create_dir_all(source.join("content/assets")).unwrap();
    fs::write(
        source.join("zel.yaml"),
        r#"version: 1
renderer: portable
book:
  version: 1
  title: Field recordings
  authors: [Zellij]
  chapters:
    - {id: first, source: first.md}
    - {id: second, source: second.md}
"#,
    )
    .unwrap();
    fs::write(
        source.join("content/first.md"),
        r#"# First

::: selector
## Location

### Ridge
Record the wind.

### Valley
Listen for an echo.

::actions [Next :: second.md#answer]
:::

::: story film
::film src=assets/take.mp4 captions=assets/take.vtt
## Take one

[Read the transcript :: second.md#answer]

### Dawn
::clip start=0 end=1
![Dawn waveform :: assets/wave.png]
Listen for the first bird.

### Dusk
::clip start=1 end=2
![Dusk waveform :: assets/wave.png]
Record the last song.
:::
"#,
    )
    .unwrap();
    fs::write(
        source.join("content/second.md"),
        r#"# Second

@hero glow
## Answer
A recording from the valley.
@actions [Return :: first.md#location]
@end

::: benchmark unit=fps
## Playback

| Mode | Quality | Field | Studio |
| --- | --- | --- | --- |
| Wide | High | 30 | 60 |
| Wide | Low | 48 | 90 |
:::
"#,
    )
    .unwrap();
    fs::write(
        source.join("content/assets/wave.png"),
        include_bytes!("../../../../engine/scripts/fixtures/pdf-book/content/assets/wave.png"),
    )
    .unwrap();
    let out = source.join("site");
    build(&source, &out, BuildOptions::default()).unwrap();
    let html = fs::read_to_string(out.join("first.html")).unwrap();
    assert!(
        html.contains("href=\"second.html#answer\"") && html.contains("src=\"assets/wave.png\"")
    );
    let native = pdf::prepare(
        &SiteInput::from(&source),
        &source.join("print"),
        BuildOptions::default(),
        true,
    )
    .unwrap();
    let hosted = pdf::prepare_hosted(
        &SiteInput::from(&source),
        &source.join("hosted"),
        BuildOptions::default(),
    )
    .unwrap();
    assert_eq!(native.source.files, hosted.source.files);
    let tex = std::str::from_utf8(&native.source.files[Utf8Path::new("book.tex")]).unwrap();
    for text in [&html[..], tex] {
        let mut rest = text;
        for part in [
            "Record the wind.",
            "Listen for an echo.",
            "Read the transcript",
            "Listen for the first bird.",
            "Record the last song.",
        ] {
            rest = rest
                .split_once(part)
                .unwrap_or_else(|| panic!("missing or out of order: {part}"))
                .1;
        }
        assert!(!text.contains("::") && !text.contains("take.mp4"));
    }
    assert!(tex.contains("Unit: fps") && tex.contains("Studio") && tex.contains("90"));
    assert!(tex.contains("includegraphics"));
    assert!(
        !fs::read_to_string(out.join("_zellij/search.js"))
            .unwrap()
            .contains("::actions")
    );
}

#[test]
fn literal_tags_nested_sections_and_protected_markdown() {
    let (_temp, source) = fixture();
    let body = r#"<Grid variant="bento" columns="2">
## Cases

<Cell span="2" />
<Hero variant="glow">
<Title color="solid" />
### First
<Actions>[See :: #next]</Actions>
</Hero>
<Row />
### Next
`[Unchanged :: missing.md]`
</Grid>

@hero wrote this paragraph.

[Existing :: text](#next) and [Reference :: text][ok].

[ok]: #next

```md
::: grid
[Leave :: missing.md]
```
"#;
    fs::write(source.join("index.md"), body).unwrap();
    let out = source.with_file_name("preview");
    let report = build(&source, &out, BuildOptions::default()).unwrap();
    assert!(report.warnings.is_empty());
    let html = fs::read_to_string(out.join("index.html")).unwrap();
    for part in [
        "href=\"#next\">See",
        "Unchanged :: missing.md",
        "Existing :: text",
        "Reference :: text",
        "@hero wrote",
    ] {
        assert!(html.contains(part), "{part}");
    }
    assert!(!html.contains("&lt;Hero"));
}

#[test]
fn malformed_sections_and_unsafe_links_are_diagnostics_on_original_lines() {
    let (_temp, source) = fixture();
    for body in [
        "::: hero glow",
        "::: hero wrong\n:::",
        "::: grid columns=7\n:::",
        "[Bad :: javascript:alert(1)]",
        "[Bad :: https&#58;//example.com]",
    ] {
        fs::write(
            source.join("index.md"),
            format!("---\r\ntitle: Test\r\n---\r\n# Heading\r\n{body}"),
        )
        .unwrap();
        let report = check(&source, true);
        assert!(!report.ok, "{body}");
        assert_eq!(report.diagnostics[0].file.as_deref(), Some("index.md"));
        assert!(
            report.diagnostics[0].message.contains("line 5:"),
            "{:?}",
            report.diagnostics
        );
    }
    for body in [
        "::: section\n@end",
        "@hero\n::title color=gradient\n@end",
        "::: section\n::oops\n:::",
        "::: hero\n::actions text\n:::",
        "[Missing :: absent.md]",
    ] {
        fs::write(source.join("index.md"), body).unwrap();
        assert!(!check(&source, true).ok, "{body}");
    }
}
