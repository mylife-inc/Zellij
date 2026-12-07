# Expanded font feasibility — 7 December 2026

Status: local feasibility only; CLI configuration, downloading and shared web/PDF selection remain to implement. No new font pack is published.

The existing cached LuaHBTeX compiler typeset a synthetic four-page specimen with 16 unchanged static OTF faces. Source Serif, Cormorant, IBM Plex Sans and IBM Plex Mono each include regular, bold, italic and bold italic. No host font installation or font conversion was used. The isolated compiler process uses the existing restricted environment.

All 16 faces are embedded, subset and have Unicode maps. Extracted French, German and Spanish text is preserved. Cormorant body output was visually inspected. All 16 original OTF faces also load directly from a synthetic file:// page in Chromium and WebKit with zero HTTP requests. This does not establish Arabic/CJK coverage, mathematical-font matching, heading configuration, integration with Zellij book styling or native-platform qualification.

## Pinned upstream candidates

- source-serif: https://github.com/adobe-fonts/source-serif/releases/download/4.005R/source-serif-4.005_Desktop.zip; archive 17634695 bytes; SHA-256 `549fdb8f9a682bd06944298621404969f6de77c2e422ff3b8244a1dcd6a0c425`.
- cormorant: https://github.com/CatharsisFonts/Cormorant/releases/download/v4.002/Cormorant_Essentials_v4.002.zip; archive 2906753 bytes; SHA-256 `a64e2a00705ca9f0063f19062697530264e436e1e2d0bb4336df1cae85c0c7e4`.
- plex-sans: https://github.com/IBM/plex/releases/download/%40ibm/plex-sans%401.3.6/ibm-plex-sans.zip; archive 10159915 bytes; SHA-256 `a52bd405930040a6bfdb5c8aff67f1b7205538999986e2186d8f8895ca6a5de1`.
- plex-mono: https://github.com/IBM/plex/releases/download/%40ibm/plex-mono%402.5.0/ibm-plex-mono.zip; archive 6940652 bytes; SHA-256 `6d23f01257663d8cc49a0d64c22ced630b79e0e2a0ac08a0da86e9a38bbc481c`.

The 16 selected font files total 2,900,032 bytes before compression. Original license files accompany each family. Prototype per-family tar.gz archives of four faces plus the original license are:

- plex-sans: 329354 bytes.
- source-serif: 477548 bytes.
- cormorant: 717541 bytes.
- plex-mono: 250908 bytes.

The specimen PDF is 66,593 bytes, SHA-256 `e17ae2c4bc66ad65bec77f54848f1e9942436b84106013faa30e239ceeb97b52`. These are feasibility sizes, not release-asset commitments.

## Implementation requirements

- Use immutable checksum-pinned family packs under ZELLIJ_HOME; preserve existing built-in defaults and download only requested families.
- Select coordinated body, heading and code families for the book, with explicit print overrides. Resolve concrete files before preparation; keep the library formatter free of downloads.
- Include selected pack versions and font bytes in rendering/PDF fingerprints. Do not change content revision when only print styling changes.
- Preserve original font names and licenses. Prefer original static faces; do not require variable-font conversion on user machines.
- Emit only selected files for portable/rich web and PDF. Validate rich file:// fonts, not only HTTP display.
- Test cold and offline caches, concurrent preparation, interruption, corrupt input and unchanged prior outputs.
- Confirm glyph coverage and return actionable errors for incompatible script selections. Extend three-OS native PDF/browser fixtures before publication.

## Current source integration map

- `zellij-core/src/book.rs::Manifest` owns the shared web/print book metadata. Add optional coordinated typography there; omission must keep serialization/revision bytes unchanged. Use catalog IDs, not system font names or authored TeX paths.
- `zellij-core/src/pdf.rs::Style` already has print-only `body-font` and `title-font`. Preserve their spelling and behavior, extend the family catalog, and add a code-font override only where it is actually applied. Resolve print overrides over book selections rather than applying them to website output.
- `zellij-docs/src/lib.rs::BuildOptions` is passed into portable/hosted/PDF preparation. Keep catalog metadata separate from verified file bytes: checks can resolve known IDs without network access, while render preparation requires selected verified assets. Do not download from the document library.
- `zellij-docs/src/pdf.rs::prepare_output` compiles once, stages output and carries concrete TeX/font files into both cached and container backends. Reuse this boundary; font additions do not require a new user executable. Existing PDF log validation rejects `Missing character:` and must remain active.
- `zellij-docs/src/print_language.rs` currently guards Arabic/Libertinus incompatibility. Preserve Amiri defaults and reject unsupported selections explicitly. Latin sample success is not general Unicode coverage; do not let browser fallback imply PDF coverage.
- The CLI's PDF and rich-renderer package loaders already validate hashes, extraction bounds, regular files and cancellation. Reuse the transfer/lock mechanisms with a small immutable per-family inventory rather than adapting the renderer's executable payload or downloading all families.
- Resolve selected assets before output replacement. Re-evaluate selections when a watch/preview rebuild reads changed configuration; a one-time resolved set would miss a later font change.
- Bind selected catalog versions and hashes to generated stylesheet/print fingerprints. Print-only changes must not alter content revision or online book typography.
- Export only selected original static OTF files plus notices. Test explicit body/heading/code application and all four faces in actual rich file:// output, not only a standalone FontFace proof.
- Release retirement must retain font artifacts referenced by supported installed candidates. Decide the immutable font-pack release namespace before publishing; the local feasibility archives are not release assets.

This is the implementation map for the next increment, not a claim that font selection or downloading is already available.

## Formatting compatibility finding

An additional three-pass offline specimen requests small capitals from every
family. Source Serif and Cormorant produce no font-shape substitution warning;
Plex Sans and Plex Mono report an undefined small-cap shape and substitute the
ordinary shape. The specimen PDF hash is
`703acfdb69fa8e4aaf03a9cc564abed40bbab414ed64f6c1ded11848a3e35cf9`.
This is a font-integration constraint: a successful PDF and Unicode extraction
do not by themselves establish preservation of requested citation formatting.
The new catalog must expose supported shapes and define explicit handling of
unsupported requests; do not silently substitute ordinary letters. The original
prototype log checks did not reject these warnings. The subsequent
[PDF font-shape correction](zellij-pdf-font-shapes-2026-12-07.md) adds rejection
to both production paths. These packs are not shipped.

## Six-face follow-up

The original four-face proof is retained above. A later prototype adds the
unchanged upstream light and light-italic faces to every family. All 24 requested
faces render through the existing cached compiler with an empty PATH and three
passes; no font-shape substitutions or missing glyphs are reported. The PDF
embeds those 24 faces and two supporting Latin Modern faces, all subset with
Unicode maps. French/German/Spanish text and each light-weight sample survive
extraction. Source Serif's light versus regular text is visually inspected.

All 24 original faces also load from a synthetic `file://` page in Chromium
and WebKit with zero HTTP requests or page errors. These remain isolated
feasibility results; shared book settings, actual rich-site output and the
platform matrix are still required.

The six-face packs contain 4,350,276 font bytes in total. Two repeated deterministic
prototype packings agree byte for byte, including the unchanged original license
files. Compressed family sizes are 718,944 bytes (Source Serif), 1,070,300
(Cormorant), 503,861 (Plex Sans) and 374,976 (Plex Mono). The specimen PDF is
93,699 bytes, SHA-256
`47383e0565fea19134a6c7417623cb112473227a160164cd720e12c3eba355c3`.
These are still prototype packages, not published release assets.

## Combined-shape boundary

A separate Source Serif/Cormorant specimen requests small capitals together with
italics in regular, bold and light weights. All six combined requests substitute
upright small capitals. The actual log contains six individual font-shape
warnings but no final substitution summary. This is a failing compatibility
case, not evidence of combined-shape support. It exposes the summary-only guard
gap, now addressed by the linked PDF correction and a repository-owned compiler
regression. The ordinary six-face proof above remains valid; the catalog must
track small-cap compatibility per face and reject unsupported combinations.
