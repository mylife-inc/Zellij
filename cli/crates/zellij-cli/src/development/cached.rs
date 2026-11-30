use super::{DevReady, process::Tree};
use camino::Utf8Path;
use std::{
    fs, io,
    net::IpAddr,
    path::Path,
    process::Command,
    sync::atomic::AtomicBool,
    thread,
    time::{Duration, Instant},
};
use zellij_core::{Error, Result, features::Features, files};

pub(super) struct Session {
    // Drop the entire process tree before deleting its working directory.
    process: Tree,
    work: Option<tempfile::TempDir>,
    identity: String,
}
impl Session {
    pub fn start(
        content: &Utf8Path,
        port: u16,
        host: IpAddr,
        features: Option<Features>,
        offline: bool,
        stop: &AtomicBool,
    ) -> Result<Self> {
        let node = crate::rich_build::private_node(offline, stop)?;
        let sources = crate::source_package::obtain(offline, stop)?;
        let dependencies = crate::development_package::obtain(offline, stop)?;
        let home = crate::source_package::utf8(&crate::user_home::root()?)?;
        let sessions = files::contained_path(&home, Utf8Path::new("cache/development-sessions"))?;
        fs::create_dir_all(&sessions)?;
        let work = tempfile::Builder::new()
            .prefix("zel-dev-")
            .rand_bytes(16)
            .tempdir_in(&sessions)?;
        let root = crate::source_package::utf8(work.path())?;
        sources.copy("app", &root, stop)?;
        // Dependencies carry their own build manifest; the app manifest is the
        // canonical source wrapper and must keep its feature selection.
        fs::remove_file(root.join("package.json"))?;
        let modules = dependencies.prepare(work.path(), stop)?;
        let modules = ordinary_path(crate::source_package::utf8(&modules)?.as_str());
        sources.copy("engine", &root.join("node_modules/@shebka/zellij"), stop)?;
        let mut manifest: serde_json::Value =
            serde_json::from_slice(&fs::read(root.join("package.json"))?)
                .map_err(std::io::Error::other)?;
        let features = features.unwrap_or_default();
        manifest["type"] = serde_json::json!("module");
        let selection = [
            if features.maths { Some("maths") } else { None },
            if features.diagrams {
                Some("diagrams")
            } else {
                None
            },
        ]
        .into_iter()
        .flatten()
        .collect::<Vec<_>>();
        manifest["zellij"] = serde_json::json!({"features": selection});
        fs::write(
            root.join("package.json"),
            serde_json::to_vec(&manifest).map_err(std::io::Error::other)?,
        )?;
        let content = files::absolute_path(content)?;
        // JSON is also valid YAML. No authored string is interpolated into JS.
        let content = ordinary_path(content.as_str());
        fs::write(
            root.join("zellij.config.yaml"),
            serde_json::to_vec(&serde_json::json!({"version":1,"content":content}))
                .map_err(std::io::Error::other)?,
        )?;
        fs::write(
            root.join("request.json"),
            serde_json::to_vec(
                &serde_json::json!({"content":content,"host":host.to_string(),"port":port,"modules":modules}),
            )
            .map_err(std::io::Error::other)?,
        )?;
        crate::development_package::check_stop(stop)?;
        let identity = root.file_name().unwrap().to_owned();
        let mut command = Command::new(&node);
        command
            .arg(root.join("run.mjs"))
            .arg(root.join("request.json"))
            .current_dir(&root)
            // Turbopack's CSS worker resolves Node by name. Expose only the
            // verified private runtime to descendants, never the user's tools.
            .env(
                "PATH",
                ordinary_path(crate::source_package::utf8(node.parent().unwrap())?.as_str()),
            )
            .env_remove("NODE_OPTIONS")
            .env_remove("NODE_PATH")
            .env_remove("NODE_V8_COVERAGE")
            .env_remove("ZELLIJ_OUTPUT")
            .env_remove("ZELLIJ_BASE_PATH")
            .env_remove("ZELLIJ_BUILD_OVERRIDES")
            .env_remove("ZELLIJ_MATHS")
            .env_remove("NEXT_PUBLIC_ZELLIJ_DIAGRAMS")
            .env("NODE_ENV", "development")
            .env("NEXT_TELEMETRY_DISABLED", "1")
            .env("ZELLIJ_DEV_SESSION", &identity);
        let process = Tree::spawn(&mut command)?;
        Ok(Self {
            process,
            work: Some(work),
            identity,
        })
    }
    pub fn ready(&self) -> Option<DevReady> {
        let path = self
            .work
            .as_ref()?
            .path()
            .join("public/_zellij/dev-revision.json");
        if fs::metadata(&path).ok()?.len() > 4096 {
            return None;
        }
        let ready: DevReady = serde_json::from_slice(&fs::read(path).ok()?).ok()?;
        (ready.version == 1 && ready.session == self.identity && !ready.revision.is_empty())
            .then_some(ready)
    }
    pub fn try_wait(&mut self) -> Result<Option<()>> {
        let status = self.process.try_wait()?;
        if status.is_some() {
            self.cleanup()?;
        }
        status
            .map(|s| {
                if s.success() || s.code() == Some(130) || s.code() == Some(143) {
                    Ok(())
                } else {
                    Err(Error::BuildFailed)
                }
            })
            .transpose()
    }
    pub fn stop(&mut self) -> Result<()> {
        self.process.stop();
        self.cleanup()
    }
    fn cleanup(&mut self) -> Result<()> {
        let Some(work) = self.work.take() else {
            return Ok(());
        };
        // TempDir's destructor ignores errors. Own this removal explicitly so
        // shutdown cannot silently leave a session behind after one failed try.
        let root = work.keep();
        remove_session(&root, Duration::from_secs(2), |path| {
            fs::remove_dir_all(path)
        })
        .map_err(|error| {
            io::Error::new(
                error.kind(),
                format!(
                    "Could not remove development session {}: {error}",
                    root.display()
                ),
            )
        })?;
        Ok(())
    }
}
impl Drop for Session {
    fn drop(&mut self) {
        self.process.stop();
        if let Err(error) = self.cleanup() {
            zellij_core::diagnosticln!("warning: {error}");
        }
    }
}
fn remove_session(
    root: &Path,
    timeout: Duration,
    mut remove: impl FnMut(&Path) -> io::Result<()>,
) -> io::Result<()> {
    // Process-tree termination has been requested before this call. OS handles
    // and concurrent directory writes can take a moment to settle. Keep retry
    // scope to this owned session, and retain/report persistent failures.
    let deadline = Instant::now() + timeout;
    loop {
        match remove(root) {
            Ok(()) => return Ok(()),
            Err(error) if error.kind() == io::ErrorKind::NotFound && !root.try_exists()? => {
                return Ok(());
            }
            Err(error)
                if matches!(
                    error.kind(),
                    io::ErrorKind::DirectoryNotEmpty
                        | io::ErrorKind::NotFound
                        | io::ErrorKind::PermissionDenied
                        | io::ErrorKind::WouldBlock
                ) && Instant::now() < deadline =>
            {
                thread::sleep(Duration::from_millis(20))
            }
            Err(error) => return Err(error),
        }
    }
}
fn ordinary_path(value: &str) -> String {
    if cfg!(windows) {
        if let Some(path) = value.strip_prefix(r"\\?\UNC\") {
            return format!(r"\\{path}");
        }
        if let Some(path) = value.strip_prefix(r"\\?\") {
            return path.into();
        }
    }
    value.into()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn transient_session_cleanup_recovers_without_touching_shared_cache() {
        for kind in [
            io::ErrorKind::DirectoryNotEmpty,
            io::ErrorKind::NotFound,
            io::ErrorKind::PermissionDenied,
            io::ErrorKind::WouldBlock,
        ] {
            let parent = tempfile::tempdir().unwrap();
            let root = parent.path().join("session");
            let cache = parent.path().join("verified-cache");
            fs::create_dir(&root).unwrap();
            fs::create_dir(&cache).unwrap();
            fs::write(cache.join("keep"), b"verified").unwrap();
            fs::write(root.join("pending"), b"session").unwrap();
            #[cfg(unix)]
            std::os::unix::fs::symlink(&cache, root.join("dependencies")).unwrap();
            let mut attempts = 0;
            remove_session(&root, Duration::from_secs(1), |path| {
                attempts += 1;
                if attempts == 1 {
                    return Err(io::Error::from(kind));
                }
                fs::remove_dir_all(path)
            })
            .unwrap();
            assert_eq!(attempts, 2);
            assert!(!root.exists());
            assert_eq!(fs::read(cache.join("keep")).unwrap(), b"verified");
            remove_session(&root, Duration::ZERO, |path| fs::remove_dir_all(path)).unwrap();
        }
    }

    #[test]
    fn persistent_session_cleanup_error_is_bounded_and_reported() {
        let root = tempfile::tempdir().unwrap();
        fs::write(root.path().join("pending"), b"retain").unwrap();
        let started = Instant::now();
        let mut attempts = 0;
        let error = remove_session(root.path(), Duration::from_millis(40), |_| {
            attempts += 1;
            Err(io::Error::from(io::ErrorKind::PermissionDenied))
        })
        .unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::PermissionDenied);
        assert!(attempts >= 2);
        assert!(started.elapsed() < Duration::from_secs(1));
        assert_eq!(fs::read(root.path().join("pending")).unwrap(), b"retain");
    }

    #[test]
    fn other_session_cleanup_errors_are_not_retried_or_hidden() {
        let root = tempfile::tempdir().unwrap();
        let mut attempts = 0;
        let error = remove_session(root.path(), Duration::from_secs(1), |_| {
            attempts += 1;
            Err(io::Error::other("disk failure"))
        })
        .unwrap_err();
        assert_eq!(attempts, 1);
        assert_eq!(error.to_string(), "disk failure");
        assert!(root.path().is_dir());
    }
}
