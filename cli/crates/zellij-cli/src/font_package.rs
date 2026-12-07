//! Small immutable original-font packs, independent of executable releases.
use reqwest::Url;
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    io::Read,
    path::Path,
    sync::atomic::AtomicBool,
};
use zellij_core::{
    Error, Result,
    fonts::Pack,
    site::{SiteInput, is_link},
};

const LABEL: &str = "font package";
fn fail(message: impl std::fmt::Display) -> Error {
    Error::InvalidArgument(format!("{LABEL}: {message}"))
}
fn present(path: &Path) -> Result<bool> {
    match fs::symlink_metadata(path) {
        Ok(_) => Ok(true),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(e) => Err(e.into()),
    }
}
fn read(root: &Path, pack: &Pack, stop: &AtomicBool) -> Result<BTreeMap<String, Vec<u8>>> {
    crate::package_transfer::check_stop(stop, LABEL)?;
    let info = fs::symlink_metadata(root)?;
    if !info.is_dir() || is_link(&info) {
        return Err(fail("cache must be a real directory"));
    }
    let mut files = BTreeMap::new();
    for entry in fs::read_dir(root)? {
        crate::package_transfer::check_stop(stop, LABEL)?;
        let entry = entry?;
        let name = entry
            .file_name()
            .into_string()
            .map_err(|_| fail("invalid cached filename"))?;
        let record = pack
            .files
            .iter()
            .find(|r| r.name == name)
            .ok_or_else(|| fail("unexpected cached file"))?;
        let info = fs::symlink_metadata(entry.path())?;
        if !info.is_file() || is_link(&info) || info.len() != record.bytes {
            return Err(fail("invalid cached font file"));
        }
        let mut bytes = Vec::new();
        fs::File::open(entry.path())?
            .take(record.bytes + 1)
            .read_to_end(&mut bytes)?;
        if bytes.len() as u64 != record.bytes
            || format!("{:x}", Sha256::digest(&bytes)) != record.sha256
        {
            return Err(fail("cached font checksum mismatch"));
        }
        files.insert(name, bytes);
    }
    if files.len() != pack.files.len() {
        return Err(fail("missing cached font or license"));
    }
    crate::package_transfer::check_stop(stop, LABEL)?;
    Ok(files)
}
fn extract(bytes: &[u8], into: &Path, pack: &Pack, stop: &AtomicBool) -> Result<()> {
    if bytes.len() as u64 != pack.bytes || format!("{:x}", Sha256::digest(bytes)) != pack.sha256 {
        return Err(fail("download checksum mismatch"));
    }
    let mut tar = tar::Archive::new(flate2::read::GzDecoder::new(bytes));
    let mut names = BTreeSet::new();
    for entry in tar.entries()? {
        crate::package_transfer::check_stop(stop, LABEL)?;
        let entry = entry?;
        let name = String::from_utf8(entry.path_bytes().to_vec())
            .map_err(|_| fail("invalid archive path"))?;
        let record = pack
            .files
            .iter()
            .find(|r| name == format!("{}/{}", pack.id.id(), r.name))
            .ok_or_else(|| fail("unexpected archive entry"))?;
        if !entry.header().entry_type().is_file()
            || entry.size() != record.bytes
            || !names.insert(name)
        {
            return Err(fail("nonregular, duplicate or oversized archive entry"));
        }
        let mut bytes = Vec::new();
        entry.take(record.bytes + 1).read_to_end(&mut bytes)?;
        if bytes.len() as u64 != record.bytes
            || format!("{:x}", Sha256::digest(&bytes)) != record.sha256
        {
            return Err(fail("font checksum mismatch"));
        }
        fs::write(into.join(&record.name), bytes)?;
    }
    if names.len() != pack.files.len() {
        return Err(fail("incomplete font archive"));
    }
    Ok(())
}
fn obtain(
    root: &Path,
    base: &str,
    pack: &Pack,
    offline: bool,
    stop: &AtomicBool,
) -> Result<BTreeMap<String, Vec<u8>>> {
    crate::package_transfer::check_stop(stop, LABEL)?;
    let installed = root.join(pack.id.id());
    if present(&installed)? {
        return read(&installed, pack, stop).map_err(|e| {
            fail(format!(
                "{e}; inspect {} before retrying",
                installed.display()
            ))
        });
    }
    if offline {
        return Err(fail(format!(
            "{} is not cached; run this build once without --offline",
            pack.name
        )));
    }
    let base = Url::parse(&(base.trim_end_matches('/').to_owned() + "/"))
        .map_err(|_| fail("invalid download URL"))?;
    if !(base.scheme() == "https"
        || base.scheme() == "http"
            && matches!(base.host_str(), Some("localhost" | "127.0.0.1" | "[::1]")))
        || !base.username().is_empty()
        || base.password().is_some()
        || base.query().is_some()
        || base.fragment().is_some()
    {
        return Err(fail(
            "download URL requires HTTPS or loopback HTTP without credentials, query or fragment",
        ));
    }
    fs::create_dir_all(root)?;
    let stage = tempfile::Builder::new()
        .prefix(".download-")
        .tempdir_in(root)?;
    let mut archive = Vec::new();
    zellij_core::statusln!("Preparing {} fonts…", pack.name);
    crate::package_transfer::download(
        base.join(&pack.archive)
            .map_err(|_| fail("invalid archive URL"))?,
        pack.bytes,
        &mut archive,
        stop,
        LABEL,
    )?;
    extract(&archive, stage.path(), pack, stop)?;
    read(stage.path(), pack, stop)?;
    crate::package_transfer::check_stop(stop, LABEL)?;
    if let Err(error) = fs::rename(stage.path(), &installed)
        && !present(&installed)?
    {
        return Err(error.into());
    }
    read(&installed, pack, stop)
}

pub(crate) fn resolve(
    source: &SiteInput,
    print: bool,
    offline: bool,
    stop: &AtomicBool,
) -> Result<zellij_docs::fonts::Assets> {
    let selected = zellij_docs::fonts::requested(source, print)?;
    let mut assets = zellij_docs::fonts::Assets::default();
    if selected.is_empty() {
        return Ok(assets);
    }
    let release = &zellij_core::fonts::catalog().release;
    let root = crate::user_home::root()?.join("cache/fonts").join(release);
    let base = std::env::var("ZELLIJ_FONT_BASE_URL").unwrap_or_else(|_| {
        format!("https://github.com/mylife-inc/releases/releases/download/{release}")
    });
    for family in selected {
        assets.insert(family, obtain(&root, &base, family.pack(), offline, stop)?)?;
    }
    Ok(assets)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    static STOP: AtomicBool = AtomicBool::new(false);
    fn fixture() -> (Pack, Vec<u8>) {
        let mut pack: Pack = serde_json::from_value(
            serde_json::to_value(&zellij_core::fonts::catalog().families[0]).unwrap(),
        )
        .unwrap();
        let mut builder = tar::Builder::new(Vec::new());
        for (n, record) in pack.files.iter_mut().enumerate() {
            let data = format!("synthetic font or notice {n}").into_bytes();
            record.bytes = data.len() as u64;
            record.sha256 = format!("{:x}", Sha256::digest(&data));
            let mut header = tar::Header::new_gnu();
            header.set_size(data.len() as u64);
            header.set_mode(0o644);
            header.set_cksum();
            builder
                .append_data(
                    &mut header,
                    format!("{}/{}", pack.id.id(), record.name),
                    data.as_slice(),
                )
                .unwrap();
        }
        let mut gzip = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
        gzip.write_all(&builder.into_inner().unwrap()).unwrap();
        let bytes = gzip.finish().unwrap();
        pack.bytes = bytes.len() as u64;
        pack.sha256 = format!("{:x}", Sha256::digest(&bytes));
        (pack, bytes)
    }
    #[test]
    fn cached_files_are_reverified_and_never_silently_repaired() {
        let (pack, bytes) = fixture();
        let root = tempfile::tempdir().unwrap();
        let installed = root.path().join(pack.id.id());
        fs::create_dir(&installed).unwrap();
        extract(&bytes, &installed, &pack, &STOP).unwrap();
        let original = read(&installed, &pack, &STOP).unwrap();
        assert_eq!(
            obtain(
                root.path(),
                "invalid URL unused offline",
                &pack,
                true,
                &STOP
            )
            .unwrap(),
            original
        );
        let first = &pack.files[0].name;
        fs::write(installed.join(first), b"corrupt").unwrap();
        assert!(
            obtain(root.path(), "https://example.invalid", &pack, false, &STOP)
                .unwrap_err()
                .to_string()
                .contains("inspect")
        );
        assert_eq!(fs::read(installed.join(first)).unwrap(), b"corrupt");
        fs::write(installed.join(first), &original[first]).unwrap();
        fs::write(installed.join("extra"), b"unexpected").unwrap();
        assert!(read(&installed, &pack, &STOP).is_err());
        fs::remove_file(installed.join("extra")).unwrap();
        fs::remove_file(installed.join("LICENSE.txt")).unwrap();
        assert!(read(&installed, &pack, &STOP).is_err());
        assert!(
            obtain(
                root.path(),
                "https://example.invalid",
                &pack,
                true,
                &AtomicBool::new(true)
            )
            .unwrap_err()
            .to_string()
            .contains("cancelled")
        );
    }
    #[test]
    fn archives_reject_changed_identity_extra_entries_and_duplicates() {
        let (mut pack, bytes) = fixture();
        let temp = tempfile::tempdir().unwrap();
        let mut corrupt = bytes.clone();
        corrupt[0] ^= 1;
        assert!(extract(&corrupt, temp.path(), &pack, &STOP).is_err());
        for name in [
            format!("{}/{}", pack.id.id(), pack.files[0].name),
            "unexpected".into(),
        ] {
            let raw = flate2::read::GzDecoder::new(bytes.as_slice());
            let mut t = tar::Archive::new(raw);
            let mut out = tar::Builder::new(Vec::new());
            for entry in t.entries().unwrap() {
                let mut entry = entry.unwrap();
                let header = entry.header().clone();
                out.append(&header, &mut entry).unwrap();
            }
            let data = b"synthetic font or notice 0";
            let mut header = tar::Header::new_gnu();
            header.set_size(data.len() as u64);
            header.set_mode(0o644);
            header.set_cksum();
            out.append_data(&mut header, name, data.as_slice()).unwrap();
            let mut gzip =
                flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
            gzip.write_all(&out.into_inner().unwrap()).unwrap();
            let invalid = gzip.finish().unwrap();
            pack.bytes = invalid.len() as u64;
            pack.sha256 = format!("{:x}", Sha256::digest(&invalid));
            let stage = tempfile::tempdir().unwrap();
            assert!(extract(&invalid, stage.path(), &pack, &STOP).is_err());
        }
    }
    fn request(socket: &mut std::net::TcpStream) {
        socket
            .set_read_timeout(Some(std::time::Duration::from_secs(5)))
            .unwrap();
        let mut header = Vec::new();
        while !header.ends_with(b"\r\n\r\n") {
            let mut byte = [0];
            socket.read_exact(&mut byte).unwrap();
            header.push(byte[0]);
            assert!(header.len() < 8192);
        }
    }
    #[test]
    fn concurrent_downloads_publish_one_verified_cache_without_partial_files() {
        use std::{net::TcpListener, thread};
        let (pack, bytes) = fixture();
        let root = tempfile::tempdir().unwrap();
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        thread::scope(|scope| {
            let server = scope.spawn(|| {
                // Hold both responses until both builders are in the cold path.
                let mut sockets = Vec::new();
                for _ in 0..2 {
                    let (mut socket, _) = listener.accept().unwrap();
                    request(&mut socket);
                    sockets.push(socket);
                }
                for mut socket in sockets {
                    write!(
                        socket,
                        "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                        bytes.len()
                    )
                    .unwrap();
                    socket.write_all(&bytes).unwrap();
                }
            });
            let a = scope.spawn(|| obtain(root.path(), &base, &pack, false, &STOP));
            let b = scope.spawn(|| obtain(root.path(), &base, &pack, false, &STOP));
            assert_eq!(a.join().unwrap().unwrap(), b.join().unwrap().unwrap());
            server.join().unwrap();
        });
        assert_eq!(fs::read_dir(root.path()).unwrap().count(), 1);
        read(&root.path().join(pack.id.id()), &pack, &STOP).unwrap();
    }
    #[test]
    fn interrupted_downloads_leave_no_installed_or_staged_font_files() {
        use std::{
            net::TcpListener,
            sync::{atomic::Ordering, mpsc},
            thread,
        };
        for cancel in [false, true] {
            let (pack, bytes) = fixture();
            let root = tempfile::tempdir().unwrap();
            let listener = TcpListener::bind("127.0.0.1:0").unwrap();
            let base = format!("http://{}", listener.local_addr().unwrap());
            let stop = AtomicBool::new(false);
            let (sent, received) = mpsc::channel();
            let (finished, release) = mpsc::channel();
            thread::scope(|scope| {
                let server = scope.spawn(move || {
                    let (mut socket, _) = listener.accept().unwrap();
                    request(&mut socket);
                    write!(
                        socket,
                        "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                        bytes.len()
                    )
                    .unwrap();
                    socket.write_all(&bytes[..bytes.len() / 2]).unwrap();
                    sent.send(()).unwrap();
                    // Keep a read stalled until cancellation has returned.
                    if cancel {
                        release
                            .recv_timeout(std::time::Duration::from_secs(5))
                            .unwrap();
                    }
                });
                let client = scope.spawn(|| obtain(root.path(), &base, &pack, false, &stop));
                received
                    .recv_timeout(std::time::Duration::from_secs(5))
                    .unwrap();
                if cancel {
                    stop.store(true, Ordering::Release);
                }
                let error = client.join().unwrap().unwrap_err().to_string();
                if cancel {
                    assert!(error.contains("cancelled"));
                    finished.send(()).unwrap();
                }
                server.join().unwrap();
            });
            assert_eq!(fs::read_dir(root.path()).unwrap().count(), 0);
        }
    }
    #[cfg(unix)]
    #[test]
    fn cached_symlinks_are_rejected_even_when_the_target_bytes_are_valid() {
        use std::os::unix::fs::symlink;
        let (pack, bytes) = fixture();
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path().join("cache");
        fs::create_dir(&root).unwrap();
        extract(&bytes, &root, &pack, &STOP).unwrap();
        let file = root.join(&pack.files[0].name);
        let external = temp.path().join("real");
        fs::rename(&file, &external).unwrap();
        symlink(&external, &file).unwrap();
        assert!(read(&root, &pack, &STOP).is_err());
    }
}
