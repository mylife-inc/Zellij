use camino::{Utf8Path, Utf8PathBuf};
use serde_json::{Value, json};
use std::fs;
use zellij_core::site::SiteInput;
use zellij_docs::{BuildOptions, adapt_hosted, build, check, pdf};
const STYLE: &str = r#"<style xmlns="http://purl.org/net/xbiblio/csl" version="1.0" class="in-text"><info><title>Zellij synthetic author date</title><id>https://example.invalid/author-date</id></info><citation><sort><key variable="author"/></sort><layout prefix="(" suffix=")" delimiter="; "><group delimiter=", "><names variable="author"><name form="short"/></names><date variable="issued"><date-part name="year"/></date><group delimiter=" "><label variable="locator" form="short"/><text variable="locator"/></group></group></layout></citation><bibliography hanging-indent="true"><sort><key variable="author"/><key variable="issued"/></sort><layout suffix="."><group delimiter=". "><names variable="author"><name/></names><text variable="title" font-style="italic"/><names variable="editor"><name font-variant="small-caps"/></names><date variable="issued"><date-part name="year"/></date></group></layout></bibliography></style>"#;
const CATALOG: &str = r#"[{"id":"a","type":"book","title":"A careful argument","author":[{"family":"Alpha","given":"Ann"}],"editor":[{"family":"Editor","given":"Eve"}],"issued":{"date-parts":[[2024]]}},{"id":"z","type":"book","title":"Zed's <script> & argument","author":[{"family":"Zulu"}],"issued":{"date-parts":[[2025]]}}]"#;
fn fixture(root: &Utf8Path) -> Utf8PathBuf {
    let source = root.join("book");
    fs::create_dir_all(source.join("content/chapters")).unwrap();
    fs::write(source.join("zel.yaml"),"version: 1\nrenderer: portable\nbook:\n  version: 1\n  title: Citation tests\n  authors: [Zellij]\n  chapters:\n    - {id: one, source: chapters/one.md}\n    - {id: two, source: two.md}\n  bibliography:\n    source: references.json\n    style: style.csl\n    include-uncited: true\n").unwrap();
    fs::write(source.join("content/references.json"), CATALOG).unwrap();
    fs::write(source.join("content/style.csl"), STYLE).unwrap();
    fs::write(
        source.join("content/chapters/one.md"),
        "# One\n\nA sorted cluster [@z; @a, pp. 42–44].\n",
    )
    .unwrap();
    fs::write(source.join("content/two.md"), "# Two\n\nAgain [@a].\n").unwrap();
    source
}
fn publication(source: &Utf8Path) -> Value {
    let r = check(source, true);
    assert!(r.ok, "{:?}", r.diagnostics);
    serde_json::to_value(r.book.unwrap()).unwrap()
}
fn tex(source: &Utf8Path, out: &Utf8Path) -> String {
    let p = pdf::prepare(
        &SiteInput::from(source),
        out,
        BuildOptions::default(),
        false,
    )
    .unwrap();
    String::from_utf8(p.source.files[Utf8Path::new("book.tex")].clone()).unwrap()
}
#[test]
fn one_formatted_registry_drives_all_outputs() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    let book = publication(&source);
    assert_eq!(book["bibliography"]["style"], "csl");
    let refs = book["bibliography"]["references"].as_array().unwrap();
    assert_eq!(refs[0]["id"], "a");
    assert_eq!(refs[1]["id"], "z");
    assert!(refs[0]["text"].as_str().unwrap().contains("Eve Editor"));
    let site = root.join("site");
    build(&source, &site, BuildOptions::default()).unwrap();
    let page = fs::read_to_string(site.join("chapters/one.html")).unwrap();
    assert!(page.contains("../bibliography.html#_zel-bib-a"));
    assert!(page.find("_zel-bib-a").unwrap() < page.find("_zel-bib-z").unwrap());
    assert!(page.contains("42–44"));
    assert!(!page.contains("zellij-resolved-csl:"));
    let bib = fs::read_to_string(site.join("bibliography.html")).unwrap();
    assert!(bib.contains("csl-italic"));
    assert!(bib.contains("csl-small-caps"));
    assert!(bib.contains("&lt;script&gt;"));
    assert!(!bib.contains("<script> & argument"));
    let search = fs::read_to_string(site.join("_zellij/search.js")).unwrap();
    assert!(search.contains("Alpha, 2024"), "{search}");
    let hosted = root.join("hosted");
    adapt_hosted(&source, &hosted).unwrap();
    let all = fs::read_dir(hosted.join("manual"))
        .unwrap()
        .map(|e| e.unwrap().path())
        .filter(|p| p.to_string_lossy().ends_with(".zeldoc.json"))
        .map(|p| fs::read_to_string(p).unwrap())
        .collect::<String>();
    assert!(all.contains("csl-small-caps"));
    assert!(all.contains("/bibliography.html#_zel-bib-a"));
    let tex = tex(&source, &root.join("print"));
    assert!(tex.contains("\\textit{A careful argument}"));
    assert!(tex.contains("\\textsc{Eve Editor}"));
    assert!(tex.contains("42–44"));
    assert!(
        tex.contains("{\\normalfont{} }"),
        "standalone locator space: {tex}"
    );
    assert!(!tex.contains("zellij-resolved-csl:"));
}
#[test]
fn repeated_note_citations_share_authored_note_numbers_and_keep_occurrences() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    let note = STYLE.replace("class=\"in-text\"", "class=\"note\"");
    let start = note.find("<citation>").unwrap();
    let end = note.find("</citation>").unwrap() + "</citation>".len();
    let note = format!(
        "{}{}{}",
        &note[..start],
        r#"<citation><layout><choose><if position="ibid"><text value="Ibid."/></if><else><text variable="title" font-style="italic"/></else></choose></layout></citation>"#,
        &note[end..]
    );
    fs::write(source.join("content/style.csl"), note).unwrap();
    fs::write(source.join("content/chapters/one.md"),"# One\n\n[^early]: Authored [@z].\n\nFirst [@a]. Again [@a]. Note[^early]. Another [@a].\n").unwrap();
    let book = publication(&source);
    let c = &book["bibliography"]["csl"];
    assert_eq!(c["note_numbers"]["chapters/one.html"]["early"], 3);
    assert_eq!(c["note_numbers"]["two.html"]["_zel-csl-note-5"], 5);
    let citations = c["citations"].as_array().unwrap();
    assert_eq!(citations.len(), 5);
    assert!(citations[1]["content"].to_string().contains("Ibid."));
    assert!(citations[2]["content"].to_string().contains("Zed"));
    assert!(citations[2]["note"].is_null());
    assert!(!citations[3]["content"].to_string().contains("Ibid."));
    build(&source, &root.join("site"), BuildOptions::default()).unwrap();
    let html = fs::read_to_string(root.join("site/chapters/one.html")).unwrap();
    assert!(html.contains("href=\"#early\">3</a>"));
    assert!(html.contains("footnote-definition-label\">3</sup>"));
    assert_eq!(html.matches("class=\"footnote-definition\"").count(), 4);
    let tex = tex(&source, &root.join("print"));
    for n in 1..=5 {
        assert!(
            tex.contains(&format!("\\footnote[{n}]")),
            "missing {n}: {tex}"
        );
    }
    assert!(tex.contains("Ibid."));
}
#[test]
fn no_bibliography_style_has_no_phantom_route_or_links() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    let start = STYLE.find("<bibliography").unwrap();
    fs::write(
        source.join("content/style.csl"),
        format!("{}</style>", &STYLE[..start]),
    )
    .unwrap();
    let book = publication(&source);
    assert!(
        book["entries"]
            .as_array()
            .unwrap()
            .iter()
            .all(|e| e["kind"] != "bibliography")
    );
    assert!(book["bibliography"]["href"].is_null());
    build(&source, &root.join("site"), BuildOptions::default()).unwrap();
    assert!(!root.join("site/bibliography.html").exists());
    let html = fs::read_to_string(root.join("site/two.html")).unwrap();
    assert!(html.contains("Alpha"));
    assert!(!html.contains("bibliography.html#"));
    assert!(!tex(&source, &root.join("print")).contains("\\chapter{Bibliography}"));
}
#[test]
fn bibtex_preserves_editors_and_native_metadata() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    let yaml = fs::read_to_string(source.join("zel.yaml"))
        .unwrap()
        .replace("references.json", "references.bib");
    fs::write(source.join("zel.yaml"), yaml).unwrap();
    fs::write(source.join("content/references.bib"),"@book{a, title={A careful argument}, author={Alpha, Ann}, editor={Editor, Eve}, year={2024}}\n@book{z,title={Second},author={Zulu},year={2025}}").unwrap();
    let b = publication(&source);
    assert!(
        b["bibliography"]["references"][0]["text"]
            .as_str()
            .unwrap()
            .contains("Eve Editor")
    );
}
#[test]
fn local_dependencies_are_validated_and_invalidate_revision() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    let first = publication(&source);
    fs::write(
        source.join("content/style.csl"),
        STYLE.replace("delimiter=\"; \"", "delimiter=\" / \""),
    )
    .unwrap();
    assert_ne!(first["revision"], publication(&source)["revision"]);
    fs::write(source.join("content/parent.csl"), STYLE).unwrap();
    let dependent = r#"<style xmlns="http://purl.org/net/xbiblio/csl" version="1.0"><info><title>Dependent test</title><id>https://example.invalid/dependent</id><link rel="independent-parent" href="https://example.invalid/author-date"/></info></style>"#;
    fs::write(source.join("content/style.csl"), dependent).unwrap();
    assert!(!check(&source, true).ok);
    let yaml = fs::read_to_string(source.join("zel.yaml"))
        .unwrap()
        .replace(
            "style: style.csl",
            "style: style.csl\n    style-parent: parent.csl",
        );
    fs::write(source.join("zel.yaml"), yaml).unwrap();
    let before = publication(&source);
    fs::write(
        source.join("content/parent.csl"),
        STYLE.replace("delimiter=\"; \"", "delimiter=\" / \""),
    )
    .unwrap();
    assert_ne!(before["revision"], publication(&source)["revision"]);
}
#[test]
fn bad_styles_preserve_existing_output() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    let site = root.join("site");
    build(&source, &site, BuildOptions::default()).unwrap();
    let previous = fs::read(site.join("index.html")).unwrap();
    for style in [STYLE.replace("<citation>","<macro name=\"cycle\"><text macro=\"cycle\"/></macro><citation>"),STYLE.replace("<citation>","<macro name=\"a\"><text macro=\"b\"/></macro><macro name=\"b\"><text macro=\"a\"/></macro><citation>"),STYLE.replace("<citation>","<macro name=\"a\"><text macro=\"absent\"/></macro><citation>"),format!("<!DOCTYPE style [<!ENTITY bad SYSTEM 'file:///not-readable'>]>{STYLE}"),STYLE.replace("hanging-indent=\"true\"","line-spacing=\"100\""),STYLE.replace("version=\"1.0\"","version=\"1.0\" bad=\"&missing;\"")] {
        fs::write(source.join("content/style.csl"),style).unwrap();assert!(build(&source,&site,BuildOptions::default()).is_err());assert_eq!(fs::read(site.join("index.html")).unwrap(),previous);
    }
}
#[test]
fn json_metadata_without_titles_and_unicode_ids_are_preserved() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    let mut items: Value = serde_json::from_str(CATALOG).unwrap();
    items[0]["id"] = json!("α");
    items[0]["citation-key"] = json!("a");
    items[0].as_object_mut().unwrap().remove("title");
    fs::write(
        source.join("content/references.json"),
        serde_json::to_vec(&items).unwrap(),
    )
    .unwrap();
    let b = publication(&source);
    assert_eq!(b["bibliography"]["references"][0]["source_id"], "α");
    assert!(
        b["bibliography"]["references"][0]["text"]
            .as_str()
            .unwrap()
            .contains("Eve Editor")
    );
}
#[test]
fn malformed_date_boundaries_return_errors_without_panicking() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    for date in [
        json!({"raw":"2024-00"}),
        json!({"raw":"2024/2025"}),
        json!({"date-parts":[[2024],[2025]]}),
        json!({"raw":"2024-01-00"}),
        json!({"date-parts":[[]]}),
        json!({"date-parts":[[2024,-32768]]}),
        json!({"date-parts":[[2024,1,-32768]]}),
        json!({"date-parts":[[2024,13]]}),
        json!({"date-parts":[[2024,1,32]]}),
        json!({"date-parts":[[0]]}),
        json!({"date-parts":[[2024,1,1,2]]}),
    ] {
        let mut catalog: Value = serde_json::from_str(CATALOG).unwrap();
        catalog[0]["issued"] = date.clone();
        fs::write(
            source.join("content/references.json"),
            serde_json::to_vec(&catalog).unwrap(),
        )
        .unwrap();
        let result = std::panic::catch_unwind(|| check(&source, true));
        assert!(result.is_ok(), "date panicked: {date}");
        assert!(!result.unwrap().ok, "invalid date accepted: {date}");
    }
}
#[test]
fn disambiguation_and_localized_labels_are_resolved_once() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    let style = STYLE.replace(
        "<citation>",
        "<citation disambiguate-add-year-suffix=\"true\">",
    );
    fs::write(source.join("content/style.csl"), style).unwrap();
    let mut items: Value = serde_json::from_str(CATALOG).unwrap();
    items[1]["author"] = items[0]["author"].clone();
    items[1]["issued"] = items[0]["issued"].clone();
    fs::write(
        source.join("content/references.json"),
        serde_json::to_vec(&items).unwrap(),
    )
    .unwrap();
    let b = publication(&source);
    let content = b["bibliography"]["csl"]["citations"].to_string();
    assert!(content.contains("2024a"), "{content}");
    assert!(content.contains("2024b"), "{content}");
    let yaml = fs::read_to_string(source.join("zel.yaml"))
        .unwrap()
        .replace(
            "style: style.csl",
            "style: style.csl\n    locale: fr-FR\n    locales: [fr.xml]",
        );
    fs::write(source.join("zel.yaml"), yaml).unwrap();
    assert!(!check(&source, true).ok);
    fs::write(source.join("content/fr.xml"),r#"<locale xmlns="http://purl.org/net/xbiblio/csl" version="1.0" xml:lang="fr-FR"><terms><term name="page" form="short"><single>feuillet</single><multiple>feuillets</multiple></term></terms></locale>"#).unwrap();
    let b = publication(&source);
    assert!(
        b["bibliography"]["csl"]["citations"]
            .to_string()
            .contains("feuillets")
    );
    let revision = b["revision"].clone();
    let loc = fs::read_to_string(source.join("content/fr.xml"))
        .unwrap()
        .replace("feuillets", "pages");
    fs::write(source.join("content/fr.xml"), loc).unwrap();
    assert_ne!(revision, publication(&source)["revision"]);
}
#[test]
fn numeric_styles_align_labels_and_preserve_formatting() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    let start = STYLE.find("<citation>").unwrap();
    let style = format!(
        r#"{}<citation><layout prefix="[" suffix="]" delimiter=", "><text variable="citation-number" vertical-align="sup"/></layout></citation><bibliography second-field-align="flush"><layout><text variable="citation-number" suffix="."/><text variable="title" font-weight="bold"/><text value="under" text-decoration="underline"/><text value="lower" vertical-align="sub"/></layout></bibliography></style>"#,
        &STYLE[..start]
    );
    fs::write(source.join("content/style.csl"), style).unwrap();
    let b = publication(&source);
    assert_eq!(b["bibliography"]["csl"]["second_field_align"], "flush");
    assert!(!b["bibliography"]["references"][0]["first_field"].is_null());
    let tex = tex(&source, &root.join("print"));
    assert!(tex.contains("\\textsuperscript{"));
    assert!(tex.contains("\\textsubscript{lower}"));
    assert!(tex.contains("\\underline{under}"));
    assert!(tex.contains("\\textbf{"));
}
#[test]
fn valid_raw_dates_are_normalized_including_bce_years() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    for date in [
        json!({"raw":"2024-01-31~"}),
        json!({"raw":"-44"}),
        json!({"date-parts":[["2024","1","31"]]}),
    ] {
        let mut catalog: Value = serde_json::from_str(CATALOG).unwrap();
        catalog[0]["issued"] = date;
        fs::write(
            source.join("content/references.json"),
            serde_json::to_vec(&catalog).unwrap(),
        )
        .unwrap();
        publication(&source);
    }
}
#[test]
fn unsupported_ranges_types_and_runaway_styles_fail_before_formatting() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    let mut macros = String::from("<macro name=\"m0\"><text value=\"x\"/></macro>");
    for n in 1..=18 {
        macros.push_str(&format!(
            "<macro name=\"m{n}\"><text macro=\"m{}\"/><text macro=\"m{}\"/></macro>",
            n - 1,
            n - 1
        ));
    }
    fs::write(
        source.join("content/style.csl"),
        STYLE.replace("<citation>", &format!("{macros}<citation>")),
    )
    .unwrap();
    assert!(!check(&source, true).ok);
    fs::write(source.join("content/style.csl"), STYLE).unwrap();
    let mut catalog: Value = serde_json::from_str(CATALOG).unwrap();
    catalog[0]["type"] = json!("unsupported-type");
    fs::write(
        source.join("content/references.json"),
        serde_json::to_vec(&catalog).unwrap(),
    )
    .unwrap();
    assert!(!check(&source, true).ok);
    let yaml = fs::read_to_string(source.join("zel.yaml"))
        .unwrap()
        .replace("references.json", "references.bib");
    fs::write(source.join("zel.yaml"), yaml).unwrap();
    for date in ["2024/2025", "2024/..", "../2024", "-2147483648"] {
        fs::write(
            source.join("content/references.bib"),
            format!("@book{{a,title={{A}},date={{{date}}}}}\n@book{{z,title={{Z}}}}"),
        )
        .unwrap();
        let result = std::panic::catch_unwind(|| check(&source, true));
        assert!(result.is_ok(), "{date}");
        assert!(!result.unwrap().ok, "{date}");
    }
}
#[cfg(unix)]
#[test]
fn style_paths_cannot_escape_the_content_root() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    fs::write(root.join("outside.csl"), STYLE).unwrap();
    fs::remove_file(source.join("content/style.csl")).unwrap();
    std::os::unix::fs::symlink(root.join("outside.csl"), source.join("content/style.csl")).unwrap();
    assert!(!check(&source, true).ok);
}

#[test]
fn a_thousand_ambiguous_works_have_unique_suffixes_and_stable_repeats() {
    fn plain(nodes: &Value) -> String {
        nodes
            .as_array()
            .unwrap()
            .iter()
            .map(|node| {
                node.get("value")
                    .and_then(Value::as_str)
                    .map(str::to_owned)
                    .unwrap_or_else(|| plain(&node["children"]))
            })
            .collect()
    }
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    let style = STYLE.replace(
        "<citation>",
        "<citation disambiguate-add-year-suffix=\"true\">",
    );
    fs::write(source.join("content/style.csl"), style).unwrap();
    let catalog = (0..1000)
        .map(|i| {
            json!({
                "id": format!("r{i:04}"), "type":"book", "title":format!("Volume {i:04}"),
                "author":[{"family":"Shared","given":"One"}], "issued":{"date-parts":[[2024]]}
            })
        })
        .collect::<Vec<_>>();
    fs::write(
        source.join("content/references.json"),
        serde_json::to_vec(&catalog).unwrap(),
    )
    .unwrap();
    let manuscript = "# One\n\n".to_owned()
        + &(0..1000)
            .map(|i| format!("Reference [@r{i:04}].\n\n"))
            .collect::<String>();
    fs::write(source.join("content/chapters/one.md"), manuscript).unwrap();
    fs::write(
        source.join("content/two.md"),
        "# Two\n\nAgain [@r0000]. Again [@r0999].\n",
    )
    .unwrap();
    let original_yaml = fs::read_to_string(source.join("zel.yaml")).unwrap();
    for bibtex in [false, true] {
        if bibtex {
            fs::write(
                source.join("zel.yaml"),
                original_yaml.replace("references.json", "references.bib"),
            )
            .unwrap();
            let data = (0..1000).map(|i| format!("@book{{r{i:04},title={{Volume {i:04}}},author={{Shared, One}},year={{2024}}}}\n")).collect::<String>();
            fs::write(source.join("content/references.bib"), data).unwrap();
        }
        let book = publication(&source);
        let citations = book["bibliography"]["csl"]["citations"].as_array().unwrap();
        let values = citations
            .iter()
            .map(|c| plain(&c["content"]))
            .collect::<Vec<_>>();
        assert_eq!(values.len(), 1002);
        let unique = values[..1000]
            .iter()
            .collect::<std::collections::BTreeSet<_>>();
        assert_eq!(unique.len(), 1000, "suffix index wrapped; BibTeX={bibtex}");
        assert_eq!(values[0], "(Shared, 2024a)");
        assert_eq!(values[255], "(Shared, 2024iv)");
        assert_eq!(values[256], "(Shared, 2024iw)");
        assert_eq!(values[999], "(Shared, 2024all)");
        assert_eq!(values[1000], values[0]);
        assert_eq!(values[1001], values[999]);
    }
}

#[test]
fn locale_case_and_regional_fallbacks_preserve_the_requested_terms() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    let original = fs::read_to_string(source.join("zel.yaml")).unwrap();
    for (selected, supplied, embedded) in [
        ("FR-fr", "fr-fR", false),
        ("fr-CA", "fr-FR", false),
        ("fr-CA", "FR", false),
        ("fr-CA", "FR", true),
    ] {
        let terms = r#"<terms><term name="page" form="short"><single>feuillet</single><multiple>feuillets</multiple></term></terms>"#;
        let locale = format!(
            r#"<locale xmlns="http://purl.org/net/xbiblio/csl" version="1.0" xml:lang="{supplied}">{terms}</locale>"#
        );
        let style = if embedded {
            STYLE.replace("<citation>", &format!("{locale}<citation>"))
        } else {
            STYLE.into()
        };
        fs::write(source.join("content/style.csl"), style).unwrap();
        fs::write(source.join("content/fr.xml"), &locale).unwrap();
        let config = original.replace(
            "style: style.csl",
            &format!(
                "style: style.csl\n    locale: {selected}{}",
                if embedded {
                    ""
                } else {
                    "\n    locales: [fr.xml]"
                }
            ),
        );
        fs::write(source.join("zel.yaml"), config).unwrap();
        let book = publication(&source);
        assert!(
            book["bibliography"]["csl"]["citations"]
                .to_string()
                .contains("feuillets"),
            "selected={selected}, supplied={supplied}, embedded={embedded}"
        );
        assert!(
            book["bibliography"]["csl"]["locale"]
                .as_str()
                .unwrap()
                .starts_with("fr-")
        );
    }
}

#[test]
fn light_weight_reaches_pdf_without_silent_normalization() {
    let tmp = tempfile::tempdir().unwrap();
    let root = Utf8Path::from_path(tmp.path()).unwrap();
    let source = fixture(root);
    fs::write(
        source.join("content/style.csl"),
        STYLE.replace(
            "font-style=\"italic\"",
            "font-style=\"italic\" font-weight=\"light\"",
        ),
    )
    .unwrap();
    build(&source, &root.join("site"), BuildOptions::default()).unwrap();
    let html = fs::read_to_string(root.join("site/bibliography.html")).unwrap();
    assert!(html.contains("csl-light"));
    let css = fs::read_to_string(root.join("site/_zellij/style.css")).unwrap();
    assert!(css.contains(".csl-light{font-weight:300}"));
    let hosted = root.join("hosted");
    adapt_hosted(&source, &hosted).unwrap();
    let all = fs::read_dir(hosted.join("manual"))
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .filter(|path| path.to_string_lossy().ends_with(".zeldoc.json"))
        .map(|path| fs::read_to_string(path).unwrap())
        .collect::<String>();
    assert!(all.contains("csl-light"));
    let text = tex(&source, &root.join("print"));
    assert!(text.contains("\\textit{A careful argument}"));
    assert!(text.contains("\\fontseries{l}\\selectfont{}"));
}
