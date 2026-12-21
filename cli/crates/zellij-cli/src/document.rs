//! Compile one document without discovering a project or reading its neighbours.
use crate::args::DocumentArgs;
use camino::{Utf8Path, Utf8PathBuf};
use std::{fs, io, sync::atomic::Ordering};
use zellij_core::{
    Error, Result,
    site::{SiteInput, is_link},
};

#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Format {
    Html,
    Pdf,
}
impl Format {
    fn extension(self) -> &'static str {
        match self {
            Self::Html => "html",
            Self::Pdf => "pdf",
        }
    }
}
fn invalid(message: impl Into<String>) -> Error {
    Error::InvalidArgument(message.into())
}

pub(crate) fn supported(source: &Utf8Path) -> bool {
    matches!(
        source
            .extension()
            .unwrap_or_default()
            .to_ascii_lowercase()
            .as_str(),
        "md" | "mdx" | "yaml" | "yml"
    )
}

fn plan(args: &DocumentArgs, required: Option<Format>) -> Result<(Utf8PathBuf, Format)> {
    let source = Utf8Path::new(&args.file);
    if !supported(source) {
        return Err(invalid("expected a .md, .mdx, .yaml or .yml document"));
    }
    let out = args
        .out
        .as_ref()
        .map(Utf8PathBuf::from)
        .unwrap_or_else(|| source.with_extension(required.unwrap_or(Format::Html).extension()));
    let format = match out
        .extension()
        .unwrap_or_default()
        .to_ascii_lowercase()
        .as_str()
    {
        "html" => Format::Html,
        "pdf" => Format::Pdf,
        _ => return Err(invalid("document output must end in .html or .pdf")),
    };
    if let Some(kind) = required
        && format != kind
    {
        return Err(invalid(format!(
            "expected a .{} output file",
            kind.extension()
        )));
    }
    Ok((out, format))
}

fn destination(source: &Utf8Path, output: &Utf8Path, force: bool) -> Result<()> {
    match fs::symlink_metadata(output) {
        Ok(meta) => {
            if !meta.is_file() || is_link(&meta) || same_file::is_same_file(source, output)? {
                return Err(invalid(format!(
                    "{output} must be a regular output file distinct from the source"
                )));
            }
            if !force {
                return Err(invalid(format!(
                    "{output} already exists; use --force to replace it"
                )));
            }
        }
        Err(e) if e.kind() == io::ErrorKind::NotFound => (),
        Err(e) => return Err(e.into()),
    }
    Ok(())
}

pub(crate) fn compile(args: &DocumentArgs, required: Option<Format>) -> Result<()> {
    let (out, format) = plan(args, required)?;
    let source = Utf8Path::new(&args.file);
    let meta = fs::symlink_metadata(source)
        .map_err(|e| invalid(format!("cannot read document {source}: {e}")))?;
    if is_link(&meta) || !meta.is_file() || meta.len() > 4 * 1024 * 1024 {
        return Err(invalid(format!(
            "expected a regular document of at most 4 MiB: {source}"
        )));
    }
    destination(source, &out, args.force)?;
    let stop = crate::preview::signals()?;
    let work = tempfile::Builder::new().prefix("zel-document-").tempdir()?;
    let root = Utf8Path::from_path(work.path())
        .ok_or_else(|| invalid("temporary directory path is not UTF-8"))?;
    crate::rich_build::document(work.path(), source, format.extension(), args.offline, &stop)?;
    let (result, prefix) = match format {
        Format::Html => (root.join("document.html"), b"<!DOCTYPE html>".as_slice()),
        Format::Pdf => {
            let input = SiteInput::Directory(root.join("print"));
            let prepared = zellij_docs::pdf::prepare_document(&input, &root.join("output"))?;
            let prepared = crate::pdf::typeset(prepared, args.offline, &stop)?;
            for warning in prepared.publish()?.warnings {
                zellij_core::diagnosticln!("warning: {warning}");
            }
            (root.join("output/book.pdf"), b"%PDF-".as_slice())
        }
    };
    let data = fs::read(&result)
        .map_err(|_| invalid("renderer did not produce a document; check the renderer version"))?;
    if !data.starts_with(prefix) || stop.load(Ordering::Acquire) {
        return Err(invalid("document compilation failed or was cancelled"));
    }
    let parent = out
        .parent()
        .filter(|p| !p.as_str().is_empty())
        .unwrap_or(Utf8Path::new("."));
    fs::create_dir_all(parent)?;
    let stage = tempfile::Builder::new()
        .prefix(".zel-document-")
        .tempfile_in(parent)?;
    use std::io::Write;
    stage.as_file().write_all(&data)?;
    stage.as_file().sync_all()?;
    destination(source, &out, args.force)?;
    if stop.load(Ordering::Acquire) {
        return Err(invalid("document compilation cancelled"));
    }
    if args.force {
        stage.persist(&out)
    } else {
        stage.persist_noclobber(&out)
    }
    .map_err(|e| e.error)?;
    zellij_core::statusln!("✓ {out}");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(file: &str, out: Option<&str>) -> DocumentArgs {
        DocumentArgs {
            file: file.into(),
            out: out.map(str::to_owned),
            force: false,
            offline: true,
        }
    }

    #[test]
    fn output_plan_matches_both_spellings() {
        let simple = args("notes été/chapter.md", None);
        let explicit = args("notes été/chapter.md", Some("notes été/chapter.html"));
        assert_eq!(
            plan(&simple, Some(Format::Html)).unwrap().0,
            plan(&explicit, None).unwrap().0
        );
        assert_eq!(
            plan(&simple, Some(Format::Pdf)).unwrap().0,
            "notes été/chapter.pdf"
        );
        for file in ["chapter.MD", "chapter.mdx", "summary.yaml", "summary.yml"] {
            let a = args(file, Some("out/finished.pdf"));
            let (output, format) = plan(&a, None).unwrap();
            assert_eq!(output, "out/finished.pdf");
            assert!(format == Format::Pdf);
            assert!(plan(&a, Some(Format::Html)).is_err());
            assert!(plan(&args(file, Some("notes.html")), Some(Format::Pdf)).is_err());
        }
        assert!(plan(&args("image.svg", None), None).is_err());
        assert!(plan(&args("chapter.md", Some("chapter.md")), None).is_err());
        assert!(plan(&args("chapter.md", Some("out")), None).is_err());
    }

    #[test]
    fn existing_output_needs_consent_and_must_never_be_an_alias() {
        let temp = tempfile::tempdir().unwrap();
        let folder = Utf8Path::from_path(temp.path()).unwrap();
        let source = folder.join("chapter.md");
        let output = folder.join("chapter.html");
        fs::write(&source, "preserved").unwrap();
        destination(&source, &output, false).unwrap();
        fs::write(&output, "old").unwrap();
        assert!(destination(&source, &output, false).is_err());
        destination(&source, &output, true).unwrap();
        let alias = folder.join("other.html");
        fs::hard_link(&source, &alias).unwrap();
        assert!(destination(&source, &alias, true).is_err());
        assert!(destination(&source, folder, true).is_err());
        #[cfg(unix)]
        {
            let link = folder.join("linked.html");
            std::os::unix::fs::symlink(output, &link).unwrap();
            assert!(destination(&source, &link, true).is_err());
        }
        assert_eq!(fs::read_to_string(&source).unwrap(), "preserved");
    }
}
