//! Exercise the data-only MkDocs importer through the real CLI.
use std::{fs, path::Path, process::Command};

fn write(root: &Path, file: &str, data: &str) {
    let path = root.join(file);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, data).unwrap();
}
fn run(root: &Path, dry: bool, code: i32) -> String {
    let mut cmd = Command::new(env!("CARGO_BIN_EXE_zel"));
    cmd.current_dir(root)
        .args(["cv", "source", "--from", "mkdocs", "--out", "output"]);
    if dry {
        cmd.arg("--dry-run");
    }
    let result = cmd.output().unwrap();
    let report = format!(
        "{}\n{}",
        String::from_utf8_lossy(&result.stdout),
        String::from_utf8_lossy(&result.stderr)
    );
    assert_eq!(result.status.code(), Some(code), "{report}");
    if dry || code != 0 {
        assert!(!root.join("output").exists(), "{report}");
    }
    report
}
fn reject(root: &Path, reason: &str) {
    for dry in [true, false] {
        let report = run(root, dry, 2);
        assert!(report.contains(reason), "expected {reason}: {report}");
    }
}
fn read(root: &Path, file: &str) -> String {
    fs::read_to_string(root.join("output").join(file)).unwrap()
}

#[test]
fn inherited_navigation_content_root_urls_and_extensions_survive_the_real_import() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(
        root,
        "source/mkdocs.yaml",
        "INHERIT: configs/site.yml\nsite_name: Published manual\nmarkdown_extensions:\n  pymdownx.snippets:\n    check_paths: true\n",
    );
    write(
        root,
        "source/configs/site.yml",
        "INHERIT: ../base.yaml\nnav:\n  - Home: index.md\n  - Topics: [next.md]\n",
    );
    write(
        root,
        "source/base.yaml",
        "site_name: Base name\nsite_description: Inherited description\ndocs_dir: manual\nsite_url: https://old.example.test/guide/\nuse_directory_urls: false\nnav: [ignored.md]\nplugins:\n  search: {}\n  example-plugin: {token: never-print-this-setting}\nmarkdown_extensions:\n  pymdownx.snippets:\n    base_path: [absent, shared]\n  footnotes: {}\n",
    );
    write(root, "source/docs/decoy.md", "# Wrong content");
    write(
        root,
        "source/manual/index.md",
        "# Welcome\n\n--8<-- \"start.md\"\n",
    );
    write(root, "source/manual/next.md", "# Next");
    write(root, "source/manual/ignored.md", "# Omitted");
    write(
        root,
        "source/shared/start.md",
        "Inherited passage.\n\n[Next](https://old.example.test/guide/next.html#install)\n\n![Icon](icon.svg)\n",
    );
    write(root, "source/manual/icon.svg", "<svg/>");
    for dry in [true, false] {
        let report = run(root, dry, 0);
        for text in [
            "example-plugin",
            "pymdownx.snippets",
            "footnotes",
            "ignored.md",
        ] {
            assert!(report.contains(text), "{report}");
        }
        assert!(!report.contains("never-print-this-setting"));
    }
    let sidebar = read(root, "01-guide/_sidebar.yaml");
    for text in ["Inherited description", "Home", "Topics", "next"] {
        assert!(sidebar.contains(text), "{sidebar}");
    }
    assert!(read(root, "site.yaml").contains("Published manual"));
    let page = read(root, "01-guide/index.mdx");
    assert!(
        page.contains("Inherited passage.") && page.contains("/guide/next#install"),
        "{page}"
    );
    assert_eq!(read(root, "assets/imported/docs/icon.svg"), "<svg/>");
    assert!(!root.join("output/01-guide/ignored.mdx").exists());
    assert!(!root.join("output/01-guide/decoy.mdx").exists());
}

#[test]
fn bad_navigation_cannot_drop_entries_or_fall_back_to_discovery() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(root, "source/docs/index.md", "# Home");
    write(root, "source/docs/unlisted.md", "# Unlisted");
    for (config, reason) in [
        ("nav: [42]", "nav[0]"),
        ("nav: [https://example.test/]", "no Markdown pages"),
        ("plugins: [false]", "plugins[0]"),
        (
            "markdown_extensions: [pymdownx.snippets, pymdownx.snippets]",
            "only once",
        ),
        ("nav: {Home: index.md}", "nav"),
        ("nav: [index.md, {Group: [index.md, false]}]", "nav[1]"),
        ("nav: [{Home: index.md, Extra: unlisted.md}]", "nav[0]"),
        ("nav: [{Home: null}]", "nav[0]"),
        ("nav: [!ENV PAGE]", "nav[0]"),
        ("docs_dir: false", "docs_dir"),
        ("docs_dir: missing", "docs_dir"),
        ("nav: [missing.md]", "missing.md"),
        ("nav: [config.yml]", "Markdown"),
        ("nav: [index.md, {Bad: ../outside.md}]", "nav[1]"),
        ("nav: [index.md, missing.md]", "missing.md"),
        ("nav: [index.md, {}]", "nav[1]"),
    ] {
        write(root, "source/mkdocs.yml", config);
        reject(root, reason);
    }
}
#[test]
fn invalid_or_escaping_inheritance_is_never_ignored() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(root, "source/docs/index.md", "# Home");
    write(root, "source/base.yml", "INHERIT: mkdocs.yml\n");
    write(root, "outside.yml", "site_name: Outside");
    for (parent, reason) in [
        ("base.yml", "cycle"),
        ("missing.yml", "missing.yml"),
        ("../outside.yml", "INHERIT"),
        ("[]", "INHERIT"),
        ("!ENV PARENT", "INHERIT"),
        ("/etc/hosts", "INHERIT"),
    ] {
        write(root, "source/mkdocs.yml", &format!("INHERIT: {parent}\n"));
        reject(root, reason);
    }
}

#[test]
fn local_snippets_expand_in_order_before_markdown_with_page_relative_references() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(
        root,
        "source/mkdocs.yml",
        "nav: [index.md, posts/page.md]\nmarkdown_extensions:\n  - pymdownx.snippets:\n      base_path: [parts, other]\n      auto_append: [tail.md]\n      dedent_subsections: true\n",
    );
    write(
        root,
        "source/docs/posts/page.md",
        r#"---
title: Snippets
---
# A page

!!! tip
    --8<-- "body.md"

~~~text
-8<- 'example.rs:sample'
~~~

--8<--
;skip.md
lines.txt:1:2,-2:-1

links.md
--8<--

;--8<-- "literal.md"
"#,
    );
    write(root, "source/docs/index.md", "# Index");
    write(
        root,
        "source/parts/body.md",
        "First choice\n\n--8<-- \"nested.md\"",
    );
    write(root, "source/other/body.md", "Wrong choice");
    write(root, "source/other/nested.md", "Nested passage");
    write(
        root,
        "source/parts/example.rs",
        "ignored\n// --8<-- [start:sample]\n    run {foo} < input\n// --8<-- [end:sample]\nignored",
    );
    write(
        root,
        "source/parts/lines.txt",
        "one\r\ntwo\r\nskipped\r\nfour\r\nfive",
    );
    write(
        root,
        "source/parts/links.md",
        "[Home](../index.md)\n\n![Included](logo.svg)",
    );
    write(root, "source/parts/tail.md", "Appended once.");
    write(root, "source/docs/posts/logo.svg", "<svg/>");
    run(root, false, 0);
    let page = read(root, "01-guide/posts/page.mdx");
    for text in [
        "> First choice",
        "> Nested passage",
        "~~~text\nrun {foo} < input\n~~~",
        "one\ntwo\nfour\nfive",
        "[Home](</guide>)",
        "/_zellij/assets/imported/docs/posts/logo.svg",
        "--8&lt;-- \"literal.md\"",
    ] {
        assert!(page.contains(text), "missing {text} in {page}");
    }
    for text in ["Wrong choice", "ignored", "skipped", ";--8", "start:sample"] {
        assert!(!page.contains(text), "{page}");
    }
    assert_eq!(page.matches("Appended once.").count(), 1);
    assert!(read(root, "01-guide/index.mdx").contains("Appended once."));
}

#[test]
fn snippet_failures_are_atomic_and_local() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(
        root,
        "source/mkdocs.yml",
        "nav: [first.md, index.md]\nmarkdown_extensions: [pymdownx.snippets]",
    );
    write(root, "source/docs/first.md", "# Already parsed");
    write(root, "source/a.md", "--8<-- \"b.md\"");
    write(root, "source/b.md", "--8<-- \"a.md\"");
    write(root, "source/lines.txt", "One\nTwo");
    write(root, "outside.md", "Outside");
    write(root, "source/.env", "must stay private");
    for (line, reason) in [
        ("--8<-- \"missing.md\"", "missing.md"),
        ("-8<- 'a.md'", "cycle"),
        ("--8<-- \"../outside.md\"", "index.md"),
        ("--8<-- \"https://example.test/secret\"", "index.md"),
        ("--8<-- \"lines.txt:missing\"", "section"),
        ("--8<-- \"lines.txt:2:1\"", "range"),
        ("--8<-- \"lines.txt:1:9\"", "range"),
        ("--8<--\nlines.txt", "unterminated"),
        ("--8<-- \".git/config\"", "index.md"),
        ("--8<-- \".env\"", "hidden"),
        ("--8<-- \"C:\\demo.txt\"", "forward slashes"),
    ] {
        write(
            root,
            "source/docs/index.md",
            &format!("# Title\n\n{line}\n"),
        );
        reject(root, reason);
    }
}

#[cfg(unix)]
#[test]
fn inherited_configs_and_snippets_reject_symlinks_even_inside_source() {
    use std::os::unix::fs::symlink;
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(root, "source/docs/index.md", "--8<-- \"link.yml\"");
    write(root, "source/original.yml", "site_name: Raw");
    symlink("original.yml", root.join("source/link.yml")).unwrap();
    for config in [
        "INHERIT: link.yml",
        "markdown_extensions: [pymdownx.snippets]",
    ] {
        write(root, "source/mkdocs.yml", config);
        reject(root, "symbolic links");
    }
}

#[test]
fn replacing_inherited_lists_disables_snippets_and_allows_derived_navigation() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(
        root,
        "source/base.yml",
        "plugins: [macros]\nmarkdown_extensions: [pymdownx.snippets]\nnav: [missing.md]\n",
    );
    write(
        root,
        "source/mkdocs.yml",
        "INHERIT: base.yml\nnav: []\nsite_name: \"Manual !!python/text\"\nplugins: [search]\nmarkdown_extensions:\n  - pymdownx.emoji:\n      emoji_index: !!python/name:material.extensions.emoji.twemoji\n",
    );
    write(
        root,
        "source/docs/index.md",
        "# Home\n\n--8<-- \"absent.md\"\n",
    );
    let report = run(root, false, 0);
    assert!(
        !report.contains("macros") && !report.contains("pymdownx.snippets"),
        "{report}"
    );
    assert!(
        report.contains("search") && report.contains("pymdownx.emoji"),
        "{report}"
    );
    assert!(read(root, "site.yaml").contains("Manual !!python/text"));
    assert!(read(root, "01-guide/index.mdx").contains("absent.md"));
}

#[test]
fn fails_before_writing_for_unsupported_snippet_options_or_excessive_depth() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(root, "source/docs/index.md", "--8<-- \"0.txt\"");
    for (setting, reason) in [
        ("base_path: !ENV SOURCE", "base_path"),
        ("base_path: !relative $unknown/path", "base_path"),
        ("base_path: !relative $docs_dir/../outside", "hidden"),
        ("url_download: true", "url_download"),
        ("restrict_base_path: false", "restrict_base_path"),
        ("base_path: .private", "hidden"),
        ("encoding: latin-1", "UTF-8"),
    ] {
        write(
            root,
            "source/mkdocs.yml",
            &format!("markdown_extensions:\n  pymdownx.snippets:\n    {setting}\n"),
        );
        reject(root, reason);
    }
    for i in 0..33 {
        write(
            root,
            &format!("source/{i}.txt"),
            &format!("--8<-- \"{}.txt\"", i + 1),
        );
        write(
            root,
            &format!("source/{i}.yml"),
            &format!("INHERIT: {}.yml", i + 1),
        );
    }
    write(root, "source/mkdocs.yml", "INHERIT: 0.yml");
    reject(root, "32 configuration files");
    write(
        root,
        "source/mkdocs.yml",
        "markdown_extensions: [pymdownx.snippets]",
    );
    reject(root, "32 levels");
}

#[test]
fn relative_bases_follow_the_page_docs_root_and_primary_config_in_order() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(
        root,
        "source/mkdocs.yml",
        "INHERIT: settings/base.yml\ndocs_dir: manual\n",
    );
    write(
        root,
        "source/settings/base.yml",
        r#"nav:
  - index.md
  - Topics: [one/page.md, two/page.md]
  - Parent: ../
  - Bugs: /bugs/
markdown_extensions:
  pymdownx.snippets:
    base_path:
      - !relative
      - !relative $docs_dir/fragments
      - !relative $config_dir/common
    auto_append: [footer.txt]
"#,
    );
    write(root, "source/manual/index.md", "# Start");
    write(
        root,
        "source/manual/fragments/shared.txt",
        "Shared from manual.\n\n--8<-- \"example.txt\"",
    );
    write(root, "source/common/footer.txt", "Primary footer.");
    write(
        root,
        "source/manual/fragments/example.txt",
        "Wrong directory.",
    );
    for dir in ["one", "two"] {
        write(
            root,
            &format!("source/manual/{dir}/page.md"),
            "# Page\n\n--8<-- \"shared.txt\"",
        );
        write(
            root,
            &format!("source/manual/{dir}/example.txt"),
            &format!("Page {dir}."),
        );
    }
    let report = run(root, false, 0);
    assert!(
        report.contains("Parent") && report.contains("/bugs/"),
        "{report}"
    );
    for dir in ["one", "two"] {
        let page = read(root, &format!("01-guide/{dir}/page.mdx"));
        for text in [
            "Shared from manual.",
            &format!("Page {dir}."),
            "Primary footer.",
        ] {
            assert!(page.contains(text), "missing {text}: {page}");
        }
        assert!(!page.contains("Wrong directory."), "{page}");
    }
    assert!(read(root, "01-guide/index.mdx").contains("Primary footer."));
}

#[test]
fn mkdocs_alternate_extensions_use_page_routes_and_cannot_leak_as_assets() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(root, "source/mkdocs.yml", "nav: null");
    write(
        root,
        "source/docs/index.mdown",
        "# Home\n\n[Topic](topic.mkdn)\n\n[Guide](guide)\n",
    );
    write(
        root,
        "source/docs/topic.mkdn",
        "# Topic\n\n[Next](guide.mkd)",
    );
    write(root, "source/docs/guide.mkd", "# Guide");
    run(root, false, 0);
    let page = read(root, "01-guide/index.mdx");
    assert!(
        page.contains("/guide/topic") && page.contains("/guide/guide"),
        "{page}"
    );
    assert!(read(root, "01-guide/topic.mdx").contains("/guide/guide"));
    assert!(read(root, "01-guide/guide.mdx").contains("# Guide"));
    let omitted = tempfile::tempdir().unwrap();
    let root = omitted.path();
    write(root, "source/mkdocs.yml", "nav: [index.md]");
    write(
        root,
        "source/docs/index.md",
        "# Home\n\n[Draft](draft.mkdn)",
    );
    write(root, "source/docs/draft.mkdn", "# Not selected");
    let report = run(root, false, 0);
    assert!(report.contains("draft.mkdn"), "{report}");
    assert!(!root.join("output/assets/imported/docs/draft.mkdn").exists());
    assert!(!root.join("output/01-guide/draft.mdx").exists());
}

#[test]
fn a_leading_included_separator_does_not_replace_page_metadata() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(
        root,
        "source/mkdocs.yml",
        "nav: [index.md]\nmarkdown_extensions: [pymdownx.snippets]\n",
    );
    write(
        root,
        "source/docs/index.md",
        "\u{feff}--8<-- \"intro.txt\"\r\n\r\n# Original title\r\n",
    );
    write(root, "source/intro.txt", "---\ntitle: Included text\n---\n");
    run(root, false, 0);
    let page = read(root, "01-guide/index.mdx");
    assert!(
        page.starts_with("---\ntitle: \"Original title\"\n---"),
        "{page}"
    );
    assert!(page.contains("title: Included text"), "{page}");
}
