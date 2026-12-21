//! Build-context and failure tests without a daemon. Actual image HTTP behavior
//! is tested by engine/scripts/check-static-images.mjs in container acceptance.
#![cfg(unix)]
#[path = "support/cached_renderer.rs"]
mod cached_renderer;
use std::{fs, os::unix::fs::PermissionsExt, path::Path, process::Command};

fn command(root: &Path) -> Command {
    let mut cmd = Command::new(env!("CARGO_BIN_EXE_zel"));
    cmd.current_dir(root)
        .env(
            "PATH",
            format!("{}:/usr/bin:/bin", root.join("bin").display()),
        )
        .env("DOCKER_HOST", "unix:///fake-zellij.sock")
        .env("ZELLIJ_IMAGE", "fixture/base:test")
        .env("ZEL_PDF_BACKEND", "container");
    for key in [
        "DOCKER_CONTEXT",
        "CONTAINER_HOST",
        "CONTAINER_CONNECTION",
        "CONTAINERD_ADDRESS",
        "CONTAINERD_NAMESPACE",
    ] {
        cmd.env_remove(key);
    }
    cmd
}

fn fixture(root: &Path) {
    fs::create_dir_all(root.join("bin")).unwrap();
    fs::write(
        root.join("bin/docker"),
        r#"#!/bin/sh
case "$1" in
  info) if [ "$2" = --format ]; then echo '[]'; fi; exit 0;;
  --version) echo 'fixture docker'; exit 0;;
  build)
    printf '%s\n' "$@" > arguments
    cat > recipe
    for last do :; done
    printf '%s' "$last" > context-path
    find "$last" -type f | sed "s|$last/||" | sort > context-files
    if [ -f "$last/index.html" ]; then cp "$last/index.html" captured.html; fi
    if [ -f "$last/manual/p0.zeldoc.json" ]; then cp "$last/manual/p0.zeldoc.json" captured.json; fi
    exit "${FAKE_BUILD_EXIT:-0}";;
  *) exit 99;;
esac
"#,
    )
    .unwrap();
    fs::set_permissions(root.join("bin/docker"), fs::Permissions::from_mode(0o755)).unwrap();
    fs::create_dir_all(root.join("docs/zellij/content/nested")).unwrap();
    fs::write(
        root.join("docs/zellij/zel.yaml"),
        "version: 1\nrenderer: portable\nname: Image fixture\n",
    )
    .unwrap();
    fs::write(
        root.join("docs/zellij/content/index.md"),
        "# Image fixture\n\n[Page](nested/page.md#details)\n\n[Download](manual.pdf)\n",
    )
    .unwrap();
    fs::write(
        root.join("docs/zellij/content/nested/page.md"),
        "# Page\n\n## Details\n\n[Home](../index.md)\n",
    )
    .unwrap();
    fs::write(
        root.join("docs/zellij/content/manual.pdf"),
        "fixture download",
    )
    .unwrap();
    fs::write(
        root.join("docs/zellij/content/unused.txt"),
        "not referenced",
    )
    .unwrap();
    fs::create_dir(root.join("docs/zellij/site")).unwrap();
    fs::write(root.join("docs/zellij/site/index.html"), "previous").unwrap();
}

#[test]
fn static_alias_packages_only_compiled_files_and_cleans_up_after_success_and_failure() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    fixture(root);
    for (args, code, tag) in [
        (vec!["si"], 0, "zellij-static:latest"),
        (
            vec!["image", "static", "docs/zellij", "--tag", "acme/manual:v2"],
            1,
            "acme/manual:v2",
        ),
    ] {
        let output = command(root)
            .args(&args)
            .env("FAKE_BUILD_EXIT", code.to_string())
            .output()
            .unwrap();
        assert_eq!(
            output.status.code(),
            Some(if code == 0 { 0 } else { 3 }),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        let stdout = String::from_utf8_lossy(&output.stdout);
        assert_eq!(stdout.contains('✓'), code == 0);
        if code != 0 {
            assert!(String::from_utf8_lossy(&output.stderr).contains("site build failed"));
        }
        let arguments = fs::read_to_string(root.join("arguments")).unwrap();
        assert!(arguments.contains(&format!("-t\n{tag}\n")));
        let files = fs::read_to_string(root.join("context-files")).unwrap();
        for expected in ["index.html", "nested/page.html", "manual.pdf", "_zellij/"] {
            assert!(files.contains(expected), "{files}");
        }
        for forbidden in [".md", "zel.yaml", "unused.txt", ".zellij-output"] {
            assert!(!files.contains(forbidden), "{files}");
        }
        let context = fs::read_to_string(root.join("context-path")).unwrap();
        assert!(
            !Path::new(&context).exists(),
            "temporary export leaked: {context}"
        );
        assert_eq!(
            fs::read_to_string(root.join("docs/zellij/site/index.html")).unwrap(),
            "previous"
        );
        assert!(
            fs::read_to_string(root.join("captured.html"))
                .unwrap()
                .contains("nested/page.html#details")
        );
        let recipe = fs::read_to_string(root.join("recipe")).unwrap();
        assert!(recipe.contains("USER nginx"));
        assert!(!recipe.contains("npm"));
    }
}

#[test]
fn hosted_static_selects_content_context_and_legacy_next_keeps_its_recipe_and_tag() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    fixture(root);
    fs::write(
        root.join("docs/zellij/zel.yaml"),
        "version: 1\nrenderer: hosted\n",
    )
    .unwrap();
    fs::write(root.join("docs/zellij/content/site.yaml"), "name: Hosted\n").unwrap();
    for args in [
        vec!["si"],
        vec!["image", "build"],
        vec!["ni"],
        vec!["build", "--target", "image"],
    ] {
        let output = command(root).args(&args).output().unwrap();
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        let is_static = args[0] == "si";
        let recipe = fs::read_to_string(root.join("recipe")).unwrap();
        assert_eq!(recipe.contains("ENV ZELLIJ_OUTPUT=export"), is_static);
        assert_eq!(recipe.contains(".next/standalone"), !is_static);
        assert!(recipe.contains("FROM fixture/base:test AS build"));
        let path = fs::read_to_string(root.join("context-path")).unwrap();
        assert_eq!(
            Path::new(&path),
            root.join("docs/zellij/content").canonicalize().unwrap()
        );
        let tag = if is_static {
            "zellij-static:latest"
        } else if args[0] == "ni" {
            "zellij-next:latest"
        } else {
            "zellij:latest"
        };
        assert!(
            fs::read_to_string(root.join("arguments"))
                .unwrap()
                .contains(&format!("-t\n{tag}\n"))
        );
    }
}

#[test]
fn invalid_markdown_and_unsupported_json_never_run_an_image_build() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    fixture(root);
    fs::write(
        root.join("docs/zellij/content/index.md"),
        "# Bad\n\n[Missing](absent.md)\n",
    )
    .unwrap();
    for args in [
        vec!["si"],
        vec!["si", "--json"],
        vec!["ni"],
        vec!["ni", "--json"],
    ] {
        let output = command(root).args(args).output().unwrap();
        assert!(!output.status.success());
        assert!(!root.join("arguments").exists());
        assert_eq!(
            fs::read_to_string(root.join("docs/zellij/site/index.html")).unwrap(),
            "previous"
        );
    }
}

#[test]
fn next_alias_adapts_markdown_and_cleans_context_on_failure() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    fixture(root);
    for (args, code, tag) in [
        (vec!["ni"], 0, "zellij-next:latest"),
        (
            vec!["image", "next", "docs/zellij", "--tag", "acme/docs:v2"],
            1,
            "acme/docs:v2",
        ),
    ] {
        let out = command(root)
            .args(args)
            .env("FAKE_BUILD_EXIT", code.to_string())
            .output()
            .unwrap();
        assert_eq!(
            out.status.code(),
            Some(if code == 0 { 0 } else { 3 }),
            "{}",
            String::from_utf8_lossy(&out.stderr)
        );
        assert_eq!(
            String::from_utf8_lossy(&out.stdout).contains('✓'),
            code == 0
        );
        let args = fs::read_to_string(root.join("arguments")).unwrap();
        assert!(args.contains(&format!("-t\n{tag}\n")));
        let files = fs::read_to_string(root.join("context-files")).unwrap();
        for expected in [
            "manual/p0.zeldoc.json",
            "manual/p1.zeldoc.json",
            "manual/_sidebar.yaml",
            "site.yaml",
            "assets/portable/manual.pdf",
        ] {
            assert!(files.contains(expected), "{files}");
        }
        for private in [
            "index.md",
            "page.md",
            "unused.txt",
            "zel.yaml",
            "site/index.html",
        ] {
            assert!(!files.contains(private), "{files}");
        }
        assert!(!Path::new(&fs::read_to_string(root.join("context-path")).unwrap()).exists());
        assert_eq!(
            fs::read_to_string(root.join("docs/zellij/site/index.html")).unwrap(),
            "previous"
        );
        let recipe = fs::read_to_string(root.join("recipe")).unwrap();
        assert!(recipe.contains(".next/standalone"));
        assert!(!recipe.contains("nginx"));
    }
}

#[test]
fn platforms_reach_every_image_build_and_cli_overrides_saved_defaults() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    fixture(root);
    for renderer in ["portable", "hosted"] {
        fs::write(
            root.join("docs/zellij/zel.yaml"),
            format!("version: 1\nrenderer: {renderer}\nimage: {{platform: linux/arm64}}\n"),
        )
        .unwrap();
        fs::write(root.join("docs/zellij/content/site.yaml"), "name: Hosted\n").unwrap();
        let mut forms = vec![
            vec!["si"],
            vec!["ni"],
            vec!["image", "static"],
            vec!["image", "next"],
        ];
        if renderer == "hosted" {
            forms.extend([vec!["image", "build"], vec!["b", "--target", "image"]]);
        }
        for form in forms {
            for (extra, expected) in [
                (vec![], "linux/arm64"),
                (vec!["--platform", "linux/amd64"], "linux/amd64"),
            ] {
                let result = command(root).args(&form).args(extra).output().unwrap();
                assert!(result.status.success(), "{form:?}: {result:?}");
                let arguments = fs::read_to_string(root.join("arguments")).unwrap();
                assert!(
                    arguments.contains(&format!("--platform\n{expected}\n")),
                    "{arguments}"
                );
                assert_eq!(arguments.matches("--platform").count(), 1);
            }
        }
    }
}

#[test]
fn runtime_build_and_push_arguments_preserve_foreign_platforms() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    fixture(root);
    let script = fs::read_to_string(root.join("bin/docker"))
        .unwrap()
        .replace(
            "  *) exit 99;;",
            "  push) printf '%s\\n' \"$@\" > pushed; exit 0;;\n  *) exit 99;;",
        );
    for (program, endpoint) in [
        ("docker", "DOCKER_HOST"),
        ("podman", "CONTAINER_HOST"),
        ("nerdctl", "CONTAINERD_ADDRESS"),
    ] {
        fs::write(root.join(format!("bin/{program}")), &script).unwrap();
        fs::set_permissions(
            root.join(format!("bin/{program}")),
            fs::Permissions::from_mode(0o755),
        )
        .unwrap();
        for args in [
            vec!["si", "--platform", "linux/arm64"],
            vec!["ip", "fixture:latest"],
        ] {
            let out = command(root)
                .env_remove("DOCKER_HOST")
                .env(endpoint, "fixture")
                .args(&args)
                .output()
                .unwrap();
            assert!(out.status.success(), "{program} {args:?}: {out:?}");
        }
        let args = fs::read_to_string(root.join("arguments")).unwrap();
        assert_eq!(args.contains("--progress"), program != "podman", "{args}");
        assert!(args.contains("--platform\nlinux/arm64\n"));
        let push = fs::read_to_string(root.join("pushed")).unwrap();
        assert_eq!(
            push.contains("--all-platforms"),
            program == "nerdctl",
            "{push}"
        );
    }
}

#[test]
fn image_features_override_portable_parsing_and_hosted_recipes_without_source_changes() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    fixture(root);
    let markdown = "# Features\n\n$x^2$\n\n```mermaid\ngraph TD; A-->B;\n```\n";
    fs::write(root.join("docs/zellij/content/index.md"), markdown).unwrap();
    for renderer in ["portable", "hosted"] {
        let config = format!("version: 1\nrenderer: {renderer}\n");
        fs::write(root.join("docs/zellij/zel.yaml"), &config).unwrap();
        if renderer == "hosted" {
            fs::write(root.join("docs/zellij/content/site.yaml"), "name: Hosted\n").unwrap();
        }
        let mut forms = vec![vec!["si"], vec!["ni"]];
        if renderer == "hosted" {
            forms.extend([vec!["image", "build"], vec!["b", "--target", "image"]]);
        }
        for form in forms {
            for features in ["all", "none"] {
                let out = command(root)
                    .args(&form)
                    .args(["--features", features])
                    .output()
                    .unwrap();
                assert!(
                    out.status.success(),
                    "{renderer} {form:?} {features}: {out:?}"
                );
                let recipe = fs::read_to_string(root.join("recipe")).unwrap();
                if renderer == "portable" && form[0] == "si" {
                    let html = fs::read_to_string(root.join("captured.html")).unwrap();
                    assert_eq!(html.contains("<math"), features == "all");
                    assert_eq!(
                        html.contains("class=\"mermaid-diagram\""),
                        features == "all"
                    );
                    assert!(!recipe.contains("npm install"));
                } else {
                    let selected = if features == "all" {
                        "maths,diagrams"
                    } else {
                        "none"
                    };
                    let select = recipe
                        .find(&format!("features \"{selected}\" /app"))
                        .unwrap();
                    assert!(select < recipe.find("npm install").unwrap(), "{recipe}");
                    if renderer == "portable" {
                        let document = fs::read_to_string(root.join("captured.json")).unwrap();
                        assert_eq!(document.contains("language-math"), features == "all");
                        assert_eq!(document.contains("language-mermaid"), features == "all");
                    }
                }
                assert_eq!(
                    fs::read_to_string(root.join("docs/zellij/zel.yaml")).unwrap(),
                    config
                );
                assert_eq!(
                    fs::read_to_string(root.join("docs/zellij/content/index.md")).unwrap(),
                    markdown
                );
                assert_eq!(
                    fs::read_to_string(root.join("docs/zellij/site/index.html")).unwrap(),
                    "previous"
                );
            }
        }
    }
}

#[test]
fn hosted_dockerfiles_apply_features_without_a_runtime_and_portable_static_rejects_them() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    fixture(root);
    let rejected = command(root)
        .args([
            "image",
            "dockerfile",
            "--kind",
            "static",
            "--features",
            "all",
        ])
        .output()
        .unwrap();
    assert_eq!(rejected.status.code(), Some(2));
    assert!(String::from_utf8_lossy(&rejected.stderr).contains("already compiled HTML"));
    fs::write(
        root.join("docs/zellij/zel.yaml"),
        "version: 1\nrenderer: hosted\n",
    )
    .unwrap();
    fs::write(root.join("docs/zellij/content/site.yaml"), "name: Hosted\n").unwrap();
    fs::remove_file(root.join("bin/docker")).unwrap();
    for kind in ["static", "next"] {
        let out = command(root)
            .args(["image", "dockerfile", "--kind", kind, "--features", "none"])
            .output()
            .unwrap();
        assert!(out.status.success(), "{out:?}");
        let recipe = String::from_utf8(out.stdout).unwrap();
        assert!(
            recipe.find("features \"none\" /app").unwrap() < recipe.find("npm install").unwrap()
        );
    }
}

#[test]
fn cached_http_build_selects_features_and_preserves_previous_export_on_failure() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    fixture(root);
    fs::write(
        root.join("docs/zellij/zel.yaml"),
        "version: 1\nrenderer: hosted\n",
    )
    .unwrap();
    fs::write(root.join("docs/zellij/content/site.yaml"), "name: Hosted\n").unwrap();
    cached_renderer::install(root);
    fs::write(root.join("engine-report"), "unused build-failure report").unwrap();
    // Own the previous export with the actual native writer, avoiding a fake marker.
    let export = root.join("owned-output");
    let content = camino::Utf8Path::from_path(&root.join("docs/zellij/content"))
        .unwrap()
        .to_owned();
    let export_path = camino::Utf8Path::from_path(&export).unwrap();
    let stage = zellij_core::output::StaticOutput::prepare(&content, export_path).unwrap();
    fs::write(stage.directory.join("index.html"), "previous").unwrap();
    stage.publish().unwrap();
    for features in ["all", "none"] {
        let mut cmd = command(root);
        cached_renderer::configure(&mut cmd, root);
        let out = cmd
            .env("FAKE_EXIT", "1")
            .args([
                "build",
                "--target",
                "static",
                "--features",
                features,
                "--out",
                "owned-output",
            ])
            .output()
            .unwrap();
        assert_eq!(out.status.code(), Some(3), "{out:?}");
        let request: serde_json::Value =
            serde_json::from_slice(&fs::read(root.join("request")).unwrap()).unwrap();
        assert_eq!(request["operation"], "build");
        assert_eq!(request["target"], "static");
        assert_eq!(
            request["features"],
            if features == "all" {
                serde_json::json!(["maths", "diagrams"])
            } else {
                serde_json::json!([])
            }
        );
        assert!(!root.join("run-args").exists());
        assert_eq!(
            fs::read_to_string(export.join("index.html")).unwrap(),
            "previous"
        );
        assert_eq!(
            fs::read_to_string(root.join("docs/zellij/content/site.yaml")).unwrap(),
            "name: Hosted\n"
        );
    }
}

#[test]
fn hosted_dev_selects_features_before_startup_and_isolates_dependency_caches() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    fixture(root);
    fs::write(
        root.join("docs/zellij/zel.yaml"),
        "version: 1\nrenderer: hosted\n",
    )
    .unwrap();
    fs::write(root.join("docs/zellij/content/site.yaml"), "name: Hosted\n").unwrap();
    let script = fs::read_to_string(root.join("bin/docker")).unwrap().replace(
        "  *) exit 99;;",
        "  image) echo sha256:0123456789abcdef; exit 0;;\n  run) printf '%s\\n' \"$@\" > run-args; exit \"${FAKE_RUN_EXIT:-0}\";;\n  *) exit 99;;",
    );
    fs::write(root.join("bin/docker"), script).unwrap();
    let mut caches = std::collections::BTreeMap::new();
    for selection in [
        None,
        Some("all"),
        Some("none"),
        Some("maths"),
        Some("diagrams"),
        Some("diagrams,maths"),
    ] {
        let mut cmd = command(root);
        cmd.args(["dev", "--dev-backend", "container", "--port", "4321"]);
        if let Some(selection) = selection {
            cmd.args(["--features", selection]);
        }
        let out = cmd.output().unwrap();
        assert!(out.status.success(), "{out:?}");
        let args = fs::read_to_string(root.join("run-args")).unwrap();
        assert!(args.contains("4321:3000"));
        assert!(args.contains(":/app/content:ro"));
        let cache = args
            .lines()
            .find(|line| line.ends_with(":/app/node_modules"))
            .unwrap()
            .to_owned();
        let canonical = selection.map(|value| {
            value
                .parse::<zellij_core::features::Features>()
                .unwrap()
                .as_str()
        });
        if let Some(canonical) = canonical {
            let check = args.find("check /app/content || exit 96;").unwrap();
            let guard = args.find("featureSelectionVersion").unwrap();
            let select = args
                .find(&format!("features \"{canonical}\" /app"))
                .unwrap();
            let install = args.find("npm install").unwrap();
            assert!(check < guard && guard < select && select < install);
            assert!(install < args.find("npm run dev").unwrap());
            if let Some(previous) = caches.insert(canonical, cache) {
                assert_eq!(previous, caches[canonical]);
            }
        } else {
            assert!(!args.contains("zellij.mjs features"));
            caches.insert("default", cache);
        }
    }
    assert_eq!(
        caches
            .values()
            .collect::<std::collections::BTreeSet<_>>()
            .len(),
        5
    );
    // Startup/dependency failures must not blame content that already validated.
    for (code, message) in [
        (1, "site build failed"),
        (96, "content folder is not valid"),
        (97, "not shared"),
    ] {
        let out = command(root)
            .args(["dev", "--dev-backend", "container", "--features", "none"])
            .env("FAKE_RUN_EXIT", code.to_string())
            .output()
            .unwrap();
        assert_eq!(
            out.status.code(),
            Some(if code == 97 { 4 } else { 3 }),
            "{out:?}"
        );
        assert!(
            String::from_utf8_lossy(&out.stderr).contains(message),
            "{out:?}"
        );
    }
    assert_eq!(
        fs::read_to_string(root.join("docs/zellij/content/site.yaml")).unwrap(),
        "name: Hosted\n"
    );
    assert_eq!(
        fs::read_to_string(root.join("docs/zellij/site/index.html")).unwrap(),
        "previous"
    );
}

#[test]
fn configured_pdf_is_packaged_without_the_toolchain_and_failed_print_stops_image_build() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    fixture(root);
    let runtime = fs::read_to_string(root.join("bin/docker"))
        .unwrap()
        .replace(
            "  *) exit 99;;",
            r#"  rm) exit 0;;
  run)
    echo typeset >> pdf-runs
    for arg in "$@"; do case "$arg" in *:/out) out=${arg%:/out};; esac; done
    printf '%%PDF-1.7\nfixture\n%%%%EOF\n' > "$out/book.pdf"
    echo clean > "$out/book.log"
    exit "${FAKE_PDF_EXIT:-0}";;
  *) exit 99;;"#,
        );
    fs::write(root.join("bin/docker"), runtime).unwrap();
    fs::remove_dir_all(root.join("docs/zellij/content")).unwrap();
    fs::create_dir_all(root.join("docs/zellij/content")).unwrap();
    fs::write(
        root.join("docs/zellij/content/chapter.md"),
        "# Chapter\n\nBody.\n",
    )
    .unwrap();
    fs::write(root.join("docs/zellij/zel.yaml"), "version: 1\nrenderer: portable\npdf: {enabled: true}\nbook: {version: 1, title: Book, authors: [Author], chapters: [{id: chapter, source: chapter.md}]}\n").unwrap();
    let result = command(root).args(["si"]).output().unwrap();
    assert!(result.status.success(), "{result:?}");
    let files = fs::read_to_string(root.join("context-files")).unwrap();
    for path in [
        "_zellij/pdf/book.pdf",
        "_zellij/pdf/pdf.json",
        "_zellij/book.json",
    ] {
        assert!(files.contains(path), "{files}");
    }
    assert!(
        fs::read_to_string(root.join("captured.html"))
            .unwrap()
            .contains("_zellij/pdf/book.pdf")
    );
    let recipe = fs::read_to_string(root.join("recipe")).unwrap();
    assert!(!recipe.contains("latex"));
    assert_eq!(
        fs::read_to_string(root.join("docs/zellij/site/index.html")).unwrap(),
        "previous"
    );
    fs::remove_file(root.join("arguments")).unwrap();
    let result = command(root)
        .env("FAKE_PDF_EXIT", "1")
        .args(["si"])
        .output()
        .unwrap();
    assert_eq!(result.status.code(), Some(3), "{result:?}");
    assert!(!root.join("arguments").exists());
    assert_eq!(
        fs::read_to_string(root.join("docs/zellij/site/index.html")).unwrap(),
        "previous"
    );
}
