#!/bin/sh
#
# Install `zel`, the Zellij CLI.
#
#     curl -fsSL https://raw.githubusercontent.com/mylife-inc/releases/main/zellij/install.sh | sh
#
# Binaries live in the shared public releases repository. No token is required.
#
#   ZEL_VERSION      pin a version, e.g. v0.1.0. Default: the latest.
#   ZELLIJ_HOME     resource root. Default: ~/Dev/config/zellij.
#   ZEL_INSTALL_DIR  explicit binary location. Default: $ZELLIJ_HOME/bin.
#   ZEL_RELEASE_BASE_URL  mirror directory of assets; requires ZEL_VERSION.
#
# POSIX sh on purpose: this runs on whatever the machine has.

set -eu

REPO="${ZEL_REPO:-mylife-inc/releases}"
# Releases in the shared repository are named for the project that produced
# them, so several private repositories can publish into one public one.
SCOPE="${ZEL_SCOPE:-zellij}"

say()  { printf '\033[1;36m▸\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[1;31m✗\033[0m %s\n' "$*" >&2; exit 1; }

if [ -n "${ZEL_INSTALL_DIR:-}" ]; then
  INSTALL_DIR="$ZEL_INSTALL_DIR"
else
  zellij_root="${ZELLIJ_HOME:-}"
  if [ -z "$zellij_root" ]; then
    [ -n "${HOME:-}" ] || die "Cannot locate your home directory; set ZELLIJ_HOME to an absolute path."
    zellij_root="$HOME/Dev/config/zellij"
  fi
  case "$zellij_root" in
    /*) ;;
    *) die "ZELLIJ_HOME must be an absolute path (expand ~ to your home directory)." ;;
  esac
  INSTALL_DIR="$zellij_root/bin"
fi

need() { command -v "$1" >/dev/null 2>&1 || die "$1 is required and was not found."; }

need uname
need tar
command -v curl >/dev/null 2>&1 || command -v wget >/dev/null 2>&1 ||
  die "Either curl or wget is required."

# Authenticated whenever a token is around, because the anonymous GitHub API
# is rate-limited *by IP*, and CI runners share heavily-used address pools.
# Four jobs of one matrix installing at once is enough to hit it: one gets
# through and the rest get 403, on a public repository that needs no
# credential to read. GITHUB_TOKEN is injected into every Actions job, so this
# costs nothing to arrange and lifts the limit from 60 requests an hour to 1000.
fetch() {
  _tok="${GITHUB_TOKEN:-${GH_TOKEN:-}}"
  if command -v curl >/dev/null 2>&1; then
    if [ -n "$_tok" ]; then
      curl -fsSL -H "Authorization: Bearer $_tok" "$1"
    else
      curl -fsSL "$1"
    fi
  else
    if [ -n "$_tok" ]; then
      wget -qO- --header="Authorization: Bearer $_tok" "$1"
    else
      wget -qO- "$1"
    fi
  fi
}

fetch_to() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL -o "$2" "$1"
  else
    wget -qO "$2" "$1"
  fi
}

# ------------------------------------------------------------------ platform

os="$(uname -s)"
arch="$(uname -m)"

case "$os" in
  Linux)  os_part="unknown-linux-gnu" ;;
  Darwin) os_part="apple-darwin" ;;
  MINGW*|MSYS*|CYGWIN*)
    die "For native Windows use install.ps1 from PowerShell.
    Under WSL, install.sh selects a Linux binary." ;;
  *) die "Unsupported operating system: $os" ;;
esac

case "$arch" in
  x86_64|amd64)  arch_part="x86_64" ;;
  arm64|aarch64) arch_part="aarch64" ;;
  *) die "Unsupported architecture: $arch" ;;
esac

target="${arch_part}-${os_part}"

# ------------------------------------------------------------------- version

if [ -n "${ZEL_RELEASE_BASE_URL:-}" ] && [ -z "${ZEL_VERSION:-}" ]; then
  die "ZEL_RELEASE_BASE_URL requires an explicit ZEL_VERSION."
fi

# Keep the single-file installer usable without a JSON runtime. GitHub returns
# an array of releases. Read only direct members of each release, never a
# nested asset or the contents of a string such as the release notes.
stable_on_page() {
  LC_ALL=C awk -v scope="$SCOPE" '
    function finish_release(    version) {
      count++
      if (found || !published || !stable || index(tag, scope "-") != 1) return
      version = substr(tag, length(scope) + 2)
      if (version ~ /^v[0-9]+\.[0-9]+\.[0-9]+$/) found = version
    }
    {
      # Mask escape pairs before splitting on quotes. Escaped text cannot
      # contribute delimiters or match a literal version or field name.
      gsub(/\\./, "~")
      n = split($0, pieces, /"/)
      for (i = 1; i <= n; i++) {
        if (i % 2 == 0) {
          if (depth == 2) {
            if (key == "") key = pieces[i]
            else if (key == "tag_name") tag = pieces[i]
          }
          continue
        }
        outside = pieces[i]
        while (match(outside, /[][{},]|false/)) {
          token = substr(outside, RSTART, RLENGTH)
          outside = substr(outside, RSTART + RLENGTH)
          if (token == "{" || token == "[") {
            if (++depth == 2) { tag = key = ""; published = stable = 0 }
          } else if (token == "}" || token == "]") {
            if (depth == 2 && token == "}") finish_release()
            depth--
          } else if (depth == 2) {
            if (token == ",") key = ""
            else if (key == "draft") published = 1
            else if (key == "prerelease") stable = 1
          }
        }
      }
    }
    END {
      if (depth != 0) exit 1
      if (found) print found
      else if (count == 100) print "more"
    }'
}

if [ -n "${ZEL_VERSION:-}" ]; then
  version="$ZEL_VERSION"
else
  say "Finding the latest release"
  # The shared release history includes other projects. Follow up to ten
  # full pages, just like the Windows installer. A pinned version skips this.
  need awk
  page=1
  while :; do
    if ! releases="$(fetch "https://api.github.com/repos/$REPO/releases?per_page=100&page=$page")"; then
      die "Could not ask GitHub which $SCOPE releases exist (page $page).
    Set GITHUB_TOKEN to raise the rate limit, or pin a version with ZEL_VERSION."
    fi
    version="$(printf '%s\n' "$releases" | stable_on_page)" ||
      die "Could not parse GitHub release page $page."
    [ "$version" = more ] || break
    [ "$page" -lt 10 ] || die "No stable $SCOPE release in the first 1000 records. Pin ZEL_VERSION."
    page=$((page + 1))
  done
  [ -n "$version" ] || die "Found no stable $SCOPE release in $REPO.
    See https://github.com/$REPO/releases and pin a published tag with ZEL_VERSION."
fi

printf '%s\n' "$version" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$' ||
  die "Invalid version; expected v0.2.0 or v0.2.0-rc.1."
tag="${SCOPE}-${version}"
archive="zel-${version}-${target}.tar.gz"
base="${ZEL_RELEASE_BASE_URL:-https://github.com/$REPO/releases/download/$tag}"
base="${base%/}"
case "$base" in
  *'?'*|*'#'*|*'@'*) die "Release asset URLs must not contain credentials, a query or a fragment." ;;
esac
case "$base" in
  https://*|http://127.0.0.1:*|http://localhost:*|http://\[::1\]:*) ;;
  *) die "Release asset URLs must be HTTPS (or loopback HTTP)." ;;
esac
case "$base" in
  http://*)
    authority="${base#http://}"
    authority="${authority%%/*}"
    port="${authority##*:}"
    case "$port" in ''|*[!0-9]*) die "Release asset URLs must use a numeric loopback port." ;; esac
    ;;
esac

# ------------------------------------------------------------------ download

tmp="$(mktemp -d)"
install_stage=""
cleanup() {
  [ -z "$install_stage" ] || rm -f "$install_stage"
  rm -rf "$tmp"
}
trap cleanup EXIT
trap 'exit 1' INT TERM

say "Downloading zel $version for $target"
fetch_to "$base/$archive" "$tmp/$archive" ||
  die "No build for $target in $tag.
    See https://github.com/$REPO/releases/tag/$tag"

# A checksum that is never verified is decoration. If one is published, it has
# to match; if the download is served over a compromised connection, this is
# the only thing standing in the way.
#
# So every path that cannot verify stops, rather than warning and carrying on.
# This is a script people run as `curl … | sh`, which means whoever can
# interfere with the download can also interfere with the checksum — and the
# easiest way to do that is not to forge it but to make the request for it
# fail. A warning is not a defence against that. It is the attack succeeding
# with a note attached.
#
# Nothing legitimate is lost by refusing: every release publishes checksums, so
# a missing one means the release is broken or the response is not the one that
# was published. Both are reasons to stop.
#
# Two formats are accepted, because two things produce releases and they chose
# differently. `SHA256SUMS` — one file listing every archive — is what the local
# release path writes and what CodeSeal publishes. A `.sha256` beside each
# archive is what the GitHub Actions workflow writes.
#
# Reading only the second is what broke the first CI install of `zel`: the
# release was complete and correct, the installer asked for a file that release
# had no reason to contain, and it failed closed with a message about a broken
# release. It failed the right way about the wrong thing.
#
# SHA256SUMS is tried first: it is the conventional form, and a release that has
# both is a release in transition rather than a reason to prefer the older one.
# Finding the expected hash and checking it are separate, and the check is
# written ONCE, outside the branches.
#
# The first version of this put the comparison inside the `.sha256` branch and
# added the SHA256SUMS branch beside it. That branch found the hash, announced
# "Verifying", and then fell out of the `if` — nothing hashed the download,
# nothing compared anything, and the install proceeded. A fail-open path in the
# one place that must fail closed, and it looked correct: it printed the
# reassuring line and installed a working binary.
#
# The installation test passed *because* of the bug. Only a deliberately
# corrupted archive shows the difference, which is what the test below does.
if [ "${ZEL_INSECURE_SKIP_CHECKSUM:-}" = "1" ]; then
  warn "ZEL_INSECURE_SKIP_CHECKSUM=1 — installing without verifying the download."
else
  # ---- find the expected hash -------------------------------------------
  #
  # Two formats, because two things produce releases and they chose
  # differently. `SHA256SUMS` — one file listing every archive — is what the
  # local release path writes and what CodeSeal publishes. A `.sha256` beside
  # each archive is what the GitHub Actions workflow writes. Reading only the
  # second is what broke the first CI install of `zel`.
  expected=""
  if fetch_to "$base/SHA256SUMS" "$tmp/SHA256SUMS" 2>/dev/null; then
    # `shasum` writes "<hash>  ./<name>" or "<hash>  <name>"; accept either, and
    # match on the basename so a leading ./ cannot cause a false miss.
    expected="$(awk -v want="$archive" '
      { name = $2; sub(/^\.\//, "", name); if (name == want) { print $1; exit } }
    ' "$tmp/SHA256SUMS")"
    [ -n "$expected" ] && say "Verifying against SHA256SUMS"
  fi

  if [ -z "$expected" ] && fetch_to "$base/$archive.sha256" "$tmp/$archive.sha256" 2>/dev/null; then
    expected="$(cut -d' ' -f1 < "$tmp/$archive.sha256")"
    [ -n "$expected" ] && say "Verifying"
  fi

  if [ -z "$expected" ]; then
    die "No checksum could be fetched for $archive, so the download cannot be
    verified. Looked for SHA256SUMS and for $archive.sha256; every release
    publishes one of them, so this means either the release is incomplete or
    the response was not the published one. Nothing was installed.

    To install anyway: ZEL_INSECURE_SKIP_CHECKSUM=1"
  fi

  # ---- and check it ------------------------------------------------------
  if command -v sha256sum >/dev/null 2>&1; then
    actual="$(sha256sum "$tmp/$archive" | cut -d' ' -f1)"
  elif command -v shasum >/dev/null 2>&1; then
    actual="$(shasum -a 256 "$tmp/$archive" | cut -d' ' -f1)"
  else
    die "Neither sha256sum nor shasum is available, so the download cannot be
    verified. Install one, or re-run with ZEL_INSECURE_SKIP_CHECKSUM=1 if you
    accept an unverified binary."
  fi

  if [ "$actual" != "$expected" ]; then
    die "Checksum mismatch.
    expected $expected
    actual   $actual
    Nothing was installed."
  fi
fi

# ------------------------------------------------------------------- install

# Take one named member out of the archive, and check it is what it claims.
#
# A tarball is a list of paths chosen by whoever built it, and `tar -x` honours
# that list — including symlinks, and including members that unpack outside the
# directory you pointed it at. Naming `zel` means nothing else in the archive is
# written to disk at all, which is the difference between extracting an archive
# and trusting one.
#
# The `-L` check is the other half. A member named `zel` can be a symlink, and
# a symlink survives `chmod +x` and `mv` perfectly well — what lands on your
# PATH would be a pointer at whatever the archive chose.
#
# `--no-same-owner` is not in POSIX tar, so a shell that has not got it falls
# through to the plain form rather than failing to install.
tar --no-same-owner -xzf "$tmp/$archive" -C "$tmp" zel 2>/dev/null ||
  tar -xzf "$tmp/$archive" -C "$tmp" zel 2>/dev/null ||
  die "The archive did not contain a zel binary."

if [ ! -f "$tmp/zel" ] || [ -L "$tmp/zel" ]; then
  die "The archive's zel is not a regular file. Nothing was installed."
fi

# Validate the executable before replacing a working installation.
chmod +x "$tmp/zel"
reported="$("$tmp/zel" --version)" || die "The downloaded binary cannot run. Nothing was installed."
[ "$reported" = "zel ${version#v}" ] || die "Binary version does not match $version. Nothing was installed."
if [ -L "$INSTALL_DIR/zel" ] || { [ -e "$INSTALL_DIR/zel" ] && [ ! -f "$INSTALL_DIR/zel" ]; }; then
  die "The existing zel must be a regular file. Nothing was installed."
fi
mkdir -p "$INSTALL_DIR"
install_stage="$(mktemp "$INSTALL_DIR/.zel-install.XXXXXX")"
# Rename into place on the destination filesystem; never truncate the old inode.
cp "$tmp/zel" "$install_stage"
chmod +x "$install_stage"
mv -f "$install_stage" "$INSTALL_DIR/zel"
install_stage=""

say "Installed $INSTALL_DIR/zel"

# ---------------------------------------------------------------------- PATH

case ":$PATH:" in
  *":$INSTALL_DIR:"*) ;;
  *)
    warn "$INSTALL_DIR is not on your PATH."
    printf '\n    Add this to your shell profile:\n\n'
    # shellcheck disable=SC2016 # Print the user's future PATH expansion literally.
    printf '      export PATH="%s:$PATH"\n\n' "$INSTALL_DIR"
    ;;
esac

"$INSTALL_DIR/zel" --version

cat <<'EOF'

  Next:

    zel new portable my-docs   a documentation site that already validates
    zel build my-docs          generate HTML that opens directly from disk
    zel view my-docs --watch   build, preview and reload edits
    zel --help               everything else

  https://zellij.shebka.net/guide/quickstart
EOF
