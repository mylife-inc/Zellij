# Local fixes to biblatex 0.12.0

Imported from the crates.io archive recorded in `UPSTREAM.json`. That file keeps
the archive SHA-256, upstream commit and original hashes for every imported file.
The original MIT and Apache notices remain intact; Zellij uses the MIT option.
This does not grant new permissions over Zellij's local modifications, which
retain the repository's existing terms. Upstream package metadata describes the
original package's licensing.

Modified files are marked at their first line:

- `src/types/date.rs`: validate uncertain-year width and month ranges before
  arithmetic; parse signed years without whitespace-induced panics; accept only
  ASCII digits in numeric helpers; make conversions fallible; reject invalid
  numeric/named months and overflowing days.
- `src/lib.rs`: keep explicit date/year values through crossref/xdata inheritance,
  including intermediate xdata entries. Treat publication date as one value:
  an explicit date or year prevents parent date components from replacing it.
  When no date/year exists, inherit the first available parent's date.

The other imported files are unmodified. Test with:

```sh
cargo test --locked --manifest-path cli/Cargo.toml -p biblatex
cargo test --locked --manifest-path cli/Cargo.toml -p zellij-docs --test bibtex
```

The first command retains upstream compatibility coverage. The second exercises
Zellij's guarded reader, including inputs that crash the unpatched dependency,
publication-date precedence and preservation of the last complete export.
Reassess these patches when updating the upstream parser; do not remove them
without running the regressions against the proposed replacement.
