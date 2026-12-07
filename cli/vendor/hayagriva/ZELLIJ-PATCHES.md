# Local fix to Hayagriva 0.10.1

Imported from the crates.io archive recorded in `UPSTREAM.json`, with original
hashes for every imported file. MIT/Apache notices remain intact; Zellij uses
the MIT option. This does not grant new permissions over local modifications,
which retain the repository terms. Unchanged upstream CSL data retains its
CC-BY-SA-3.0 attribution in NOTICE. The original archive data is retained for upstream unit tests; the distributed
CLI disables that feature and does not embed the style archive.

Three files are marked at their first line:

- `Cargo.toml`: standalone upstream tests use the reviewed sibling BibLaTeX
  patch, with their own recorded lockfile. Production resolves the workspace lock.
- `src/csl/mod.rs`: retain a `usize` year-suffix index instead of truncating it to
  `u8`. Upstream wraps the 257th ambiguous entry back to the first suffix.
- `src/csl/taxonomy.rs`: format that full index. Only the modulo-26 remainder is
  converted to a letter; the division retains the full index.

All other imported files are unchanged. Test with:

```sh
cargo test --locked --manifest-path cli/vendor/hayagriva/Cargo.toml --lib --features csl-json
cargo test --locked --manifest-path cli/Cargo.toml -p zellij-docs --test csl
```

The first preserves upstream unit coverage. Zellij's synthetic regression checks
1,000 ambiguous works for unique suffixes and stable repeated citations in both
CSL-JSON and BibTeX input. Remove this patch only after the proposed upstream
replacement passes those regressions.
