#!/usr/bin/env bash
#
# What publishing `zel` means, in one place.
#
#     engine/scripts/publish.sh binary    v0.1.0 x86_64-unknown-linux-gnu [outdir]
#     engine/scripts/publish.sh checksums [dir]
#     engine/scripts/publish.sh release   v0.1.0 [dir]
#
# There were three copies of this before: the `binaries` job in
# `.github/workflows/release.yml`, `zrelease-local` in `engine/scripts/app.sh`, and —
# once the engine repository was sealed — whatever the sealed repository's
# publish workflow was going to grow. Three copies of "build it, tar it, hash
# it" is three places for the archive name to drift, and the archive name is
# the contract the installer reads.
#
# So the workflows call this, the local release calls this, and a sealed
# repository calls this after CodeSeal has decrypted `cli/`. A runner needs no
# knowledge of the project beyond which target it is on.
#
# `bash` rather than `sh`: this runs on runners and on developer machines, both
# of which have it. `install.sh` is POSIX because it runs on whatever a user
# happens to have, which is a different problem.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DIST_DEFAULT="$ROOT/engine/dist"

# The public repository that holds artefacts for several private projects.
# Releases in it are named for the project that produced them, so `zellij-v0.1.0`
# and not `v0.1.0` — `install.sh` looks for exactly that prefix.
RELEASES_REPO="${ZELLIJ_RELEASES_REPO:-mylife-inc/releases}"
SCOPE="${ZELLIJ_RELEASE_SCOPE:-zellij}"

say()  { printf '\033[1;36m▸\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31m✗\033[0m %s\n' "$*" >&2; exit 1; }

# sha256, wherever we are. Linux runners have `sha256sum`; macOS has `shasum`.
sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$@"
  else shasum -a 256 "$@"
  fi
}

require_version() {
  command -v node >/dev/null 2>&1 || die "Node 24 is required for release tooling (not for running zel)."
  node "$ROOT/engine/scripts/release-policy.mjs" outputs "${1:-}" >/dev/null || exit 1
}

# --------------------------------------------------------------------- binary
#
# Build one target and leave `<name>.tar.gz` and `<name>.tar.gz.sha256` in the
# output directory.
#
# The checksum travels with the binary because `install.sh` refuses to install
# without one — a download it cannot verify is a download it will not run.
cmd_binary() {
  command -v node >/dev/null 2>&1 || die "Node 24 is required for release packaging (not for running zel)."
  node "$ROOT/engine/scripts/package-native.mjs" "${1:-}" "${2:-}" "${3:-$DIST_DEFAULT}"
}

# ------------------------------------------------------------------ checksums
#
# One `SHA256SUMS` covering every archive present.
#
# Both forms exist because two things produce releases and they chose
# differently: the workflow writes a `.sha256` per archive, this writes the
# combined file. `install.sh` reads either — it tried only the second once, and
# failed closed on a release that was complete and correct.
cmd_checksums() {
  local dir="${1:-$DIST_DEFAULT}"
  [ -d "$dir" ] || die "$dir does not exist."

  # An empty directory must fail instead of hashing a literal wildcard.
  (
    cd "$dir"
    shopt -s nullglob
    local archives=( ./*.tar.gz ./*.zip )
    [ "${#archives[@]}" -gt 0 ] || die "No archives in $dir."
    sha256_of "${archives[@]}" > SHA256SUMS
    sha256_of -c SHA256SUMS
  )
  say "Wrote $dir/SHA256SUMS"
}

# ---------------------------------------------------------------------- image
#
# Build and push the base image `zel build` runs the engine inside.
#
# Stable releases update exact, major.minor and latest tags. Candidates only
# publish an exact version. CI builds amd64 and arm64 natively; this emergency
# local helper defaults to the requested single platform.
#   engine/scripts/publish.sh image v0.2.0-rc.1 linux/amd64,linux/arm64
cmd_image() {
  local version="${1:-}" platforms="${2:-linux/amd64}"
  require_version "$version"

  command -v docker >/dev/null 2>&1 || die "docker is required and was not found."
  docker info >/dev/null 2>&1 || die "The docker daemon is not reachable.
    context: $(docker context show 2>/dev/null), DOCKER_HOST: ${DOCKER_HOST:-unset}"

  [ -f "$ROOT/engine/docker/base.Dockerfile" ] || die "engine/docker/base.Dockerfile is missing.
    In a sealed checkout this means the repository was not decrypted."

  local image="${ZELLIJ_IMAGE:-ghcr.io/mylife-inc/zellij-base}" tags tag
  tags="$(node "$ROOT/engine/scripts/release-policy.mjs" image-tags "$version" "$image" none)" || return 1
  local tag_args=()
  while IFS= read -r tag; do tag_args+=(--tag "$tag"); done <<< "$tags"

  say "Building $image for $platforms"
  # `--push` rather than `--load`: buildx cannot load a multi-platform result
  # into the local daemon, so a build that works for one platform would fail
  # the moment somebody adds a second. Pushing behaves the same either way.
  docker buildx build \
    --platform "$platforms" \
    --file "$ROOT/engine/docker/base.Dockerfile" \
    --build-arg ZELLIJ_FEATURES=none \
    "${tag_args[@]}" \
    --push \
    "$ROOT"

  say "Pushed:"
  printf '%s\n' "$tags"
}

# -------------------------------------------------------------------- release
#
# Create the release in the public artefact repository and attach everything.
#
# The installer is attached too: a pinned version can then always be installed
# the same way the release it belongs to was.
cmd_release() {
  local version="${1:-}" dir="${2:-$DIST_DEFAULT}"
  require_version "$version"
  [ -d "$dir" ] || die "$dir does not exist."

  command -v gh >/dev/null 2>&1 || die "The GitHub CLI (gh) is required and was not found."

  # Generate notes before contacting GitHub, validating the destination and scope.
  local notes
  notes="$(node "$ROOT/engine/scripts/release-policy.mjs" notes "$version" "$RELEASES_REPO" "$SCOPE" "${ZELLIJ_IMAGE:-ghcr.io/mylife-inc/zellij-base}")" || return 1
  local tag="${SCOPE}-${version}"
  if gh release view "$tag" --repo "$RELEASES_REPO" >/dev/null 2>&1; then
    die "$tag already exists in $RELEASES_REPO."
  fi

  [ -f "$dir/SHA256SUMS" ] || cmd_checksums "$dir"
  cp "$ROOT/engine/scripts/install.sh" "$dir/install.sh"
  cp "$ROOT/engine/scripts/install.ps1" "$dir/install.ps1"

  # A version with a dash in it is a pre-release: `install.sh` skips those when
  # resolving "latest", so a release candidate cannot be installed by accident.
  local prerelease=()
  case "$version" in *-*) prerelease=(--prerelease --latest=false) ;; esac

  say "Publishing $tag to $RELEASES_REPO"
  ( cd "$dir"
    shopt -s nullglob
    local assets=( ./*.tar.gz ./*.zip ./*.sha256 SHA256SUMS install.sh install.ps1 )
    local notes_file
    notes_file="$(mktemp)"
    trap 'rm -f "$notes_file"' EXIT
    printf '%s\n' "$notes" > "$notes_file"
    gh release create "$tag" \
      --repo "$RELEASES_REPO" \
      --title "Zellij $version" \
      "${prerelease[@]}" \
      --notes-file "$notes_file" \
      "${assets[@]}" )

  say "Published https://github.com/$RELEASES_REPO/releases/tag/$tag"
}

case "${1:-}" in
  binary)    shift; cmd_binary "$@" ;;
  image)     shift; cmd_image "$@" ;;
  checksums) shift; cmd_checksums "$@" ;;
  release)   shift; cmd_release "$@" ;;
  *)
    cat >&2 <<EOF
Usage: engine/scripts/publish.sh <command>

  binary    <version> <target> [outdir]   build, package and hash one target
  image     <version> [platforms]         build and push the engine base image
  checksums [dir]                         write SHA256SUMS over the archives
  release   <version> [dir]               create the release and attach them

Environment:
  ZELLIJ_RELEASES_REPO   default mylife-inc/releases
  ZELLIJ_RELEASE_SCOPE   default zellij
  ZELLIJ_IMAGE           default ghcr.io/mylife-inc/zellij-base
EOF
    exit 2 ;;
esac
