//! Inherit data only. Each INHERIT path belongs to its declaring file. All
//! effective settings, including docs_dir, belong to the primary project.
use camino::{Utf8Path, Utf8PathBuf};
use serde_yaml_ng::{Mapping, Value};
use std::{collections::BTreeSet, io::Read};
use zellij_core::{Error, Result, files};

pub(super) fn invalid(message: impl std::fmt::Display) -> Error {
    Error::InvalidArgument(format!("MkDocs: {message}"))
}

pub(super) fn string<'a>(value: &'a Value, key: &str) -> Result<Option<&'a str>> {
    match value.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(s)) => Ok(Some(s)),
        _ => Err(invalid(format!("{key} must be a string"))),
    }
}

/// Resolve portable paths relative to a checked directory, with no implicit
/// access to the user's working directory or to siblings of the import root.
fn parent_path(declaring: &Utf8Path, path: &str) -> Result<Utf8PathBuf> {
    let mut parts: Vec<_> = declaring.as_str().split('/').collect();
    parts.pop();
    for part in path.split('/') {
        match part {
            "." => (),
            ".." if parts.pop().is_some() => (),
            "" | ".." => {
                return Err(invalid(format!(
                    "{declaring}: INHERIT must stay inside the import root"
                )));
            }
            _ => {
                files::relative_path(Utf8Path::new(part))
                    .map_err(|e| invalid(format!("{declaring}: INHERIT: {e}")))?;
                parts.push(part);
            }
        }
    }
    if parts.is_empty() {
        return Err(invalid(format!("{declaring}: INHERIT must name a file")));
    }
    Ok(parts.join("/").into())
}

pub(super) fn local_path(root: &Utf8Path, path: &str) -> Result<Utf8PathBuf> {
    if matches!(path, "." | "./") {
        return files::absolute_path(root);
    }
    let relative = path
        .strip_prefix("./")
        .unwrap_or(path)
        .trim_end_matches('/');
    files::contained_path(root, Utf8Path::new(relative))
}

pub(super) fn read(path: &Utf8Path, limit: usize) -> Result<String> {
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

fn overlay(base: &mut Mapping, overrides: Mapping) {
    for (key, value) in overrides {
        match (base.get_mut(&key), value) {
            (Some(Value::Mapping(old)), Value::Mapping(new)) => overlay(old, new),
            (_, value) => {
                base.insert(key, value);
            }
        }
    }
}

pub(super) fn load(root: &Utf8Path, primary: &str) -> Result<Value> {
    let mut visited = BTreeSet::new();
    let mut layers = Vec::new();
    let mut file = Utf8PathBuf::from(primary);
    let mut budget = 8 * 1024 * 1024;
    loop {
        if !visited.insert(file.clone()) {
            return Err(invalid(format!("INHERIT cycle at {file}")));
        }
        if visited.len() > 32 {
            return Err(invalid("INHERIT exceeds 32 configuration files"));
        }
        let path = files::contained_path(root, &file)?;
        let raw = read(&path, budget)?;
        budget -= raw.len();
        let mut value: Value = serde_yaml_ng::from_str(&raw)
            .map_err(|e| invalid(format!("{file}: invalid YAML: {e}")))?;
        value
            .apply_merge()
            .map_err(|e| invalid(format!("{file}: invalid YAML merge: {e}")))?;
        let mut map = match value {
            Value::Mapping(map) => map,
            Value::Null => Mapping::new(),
            _ => return Err(invalid(format!("{file}: expected a configuration mapping"))),
        };
        let parent = map.remove("INHERIT");
        layers.push(map);
        match parent {
            None => break,
            Some(Value::String(path)) if !path.trim().is_empty() => {
                file = parent_path(&file, &path)?
            }
            _ => {
                return Err(invalid(format!(
                    "{file}: INHERIT must be a literal relative filename"
                )));
            }
        }
    }
    let mut merged = Mapping::new();
    for layer in layers.into_iter().rev() {
        overlay(&mut merged, layer);
    }
    Ok(Value::Mapping(merged))
}

/// Accept both MkDocs configuration forms. Never echo plugin settings, which
/// may contain tokens, URLs or request headers.
fn extensions<'a>(config: &'a Value, field: &str) -> Result<Vec<(&'a str, &'a Value)>> {
    let mut entries = Vec::new();
    let mut add = |name: &'a Value, settings: &'a Value| -> Result<()> {
        let Value::String(name) = name else {
            return Err(invalid(format!("{field} requires literal names")));
        };
        if name.trim().is_empty() || name.chars().any(char::is_control) {
            return Err(invalid(format!("invalid {field} name")));
        }
        if !matches!(settings, Value::Mapping(_) | Value::Null) {
            return Err(invalid(format!(
                "{field} settings for {name} must be a mapping"
            )));
        }
        entries.push((name.as_str(), settings));
        Ok(())
    };
    match config.get(field) {
        None | Some(Value::Null) => (),
        Some(Value::Mapping(map)) => {
            for (name, settings) in map {
                add(name, settings)?;
            }
        }
        Some(Value::Sequence(list)) => {
            for (index, item) in list.iter().enumerate() {
                match item {
                    Value::String(_) => add(item, &Value::Null)?,
                    Value::Mapping(map) if map.len() == 1 => {
                        let (name, settings) = map.iter().next().unwrap();
                        add(name, settings)?;
                    }
                    _ => {
                        return Err(invalid(format!(
                            "{field}[{index}] must be a name or a single named mapping"
                        )));
                    }
                }
            }
        }
        _ => return Err(invalid(format!("{field} must be a list or mapping"))),
    }
    Ok(entries)
}

pub(super) fn inventory<'a>(
    config: &'a Value,
    notes: &mut Vec<String>,
) -> Result<Option<&'a Value>> {
    let mut snippets = None;
    for (name, _) in extensions(config, "plugins")? {
        let action = match name {
            "search" => "Zellij builds its own search index. Review custom search settings.",
            "mkdocstrings" => {
                "Generate API reference pages before importing. Python objects are not inspected."
            }
            "macros" => "Expand templates and macros before importing.",
            "awesome-pages" | "awesome-nav" => {
                "Export the final navigation to an explicit nav list before importing."
            }
            _ => "Review any generated pages, navigation changes and custom output.",
        };
        notes.push(format!("MkDocs plugin {name} was not run. {action}"));
    }
    for (name, settings) in extensions(config, "markdown_extensions")? {
        let action = match name {
            "pymdownx.snippets" => {
                if snippets.replace(settings).is_some() {
                    return Err(invalid("configure pymdownx.snippets only once"));
                }
                "Local snippets are expanded during import."
            }
            "admonition" | "pymdownx.details" | "pymdownx.tabbed" => {
                "Supported blocks become readable Markdown. Review styling and interactions."
            }
            _ => "Review extension-specific syntax and generated content.",
        };
        notes.push(format!(
            "Markdown extension {name} was read as data. {action}"
        ));
    }
    if config.get("hooks").is_some() {
        notes.push(
            "MkDocs hooks were not run. Review content and configuration generated by hooks."
                .into(),
        );
    }
    Ok(snippets)
}
