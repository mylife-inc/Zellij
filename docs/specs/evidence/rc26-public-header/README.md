# Published header and development assertion checks

`check-header.mjs` opens a generated repository showcase with `file://`, blocks
HTTP and requires no browser errors. It checks the transition property list,
the Cupertino theme's frosted endpoint and reduced-motion behavior in Chromium
and WebKit. `baseline` expects rc.25's filter interpolation; `candidate` expects
its omission. Both require the remaining transitions and the same themed filter.

Build byte-identical `examples/showcase/content` with each candidate's verified
public CLI and renderer, a separate `ZELLIJ_HOME`, an empty system `PATH` and
`zel.yaml` containing `version: 1` and `renderer: hosted`. Then run from a
checkout with the pinned Playwright dependencies and browsers installed:

```sh
node specs/evidence/rc26-public-header/check-header.mjs \
  /absolute/path/to/site/index.html v0.2.0-rc.26 candidate /absolute/path/to/result.json
```

The harness waits for the themed endpoint after scrolling. Its first local
draft incorrectly sampled the beginning of the baseline's transition and then
expected the base chrome filter instead of the Cupertino override. Inspection
of the unchanged theme source established `saturate(180%) blur(20px)` for both
candidates. These were harness setup errors; no product changes or extended
deadlines were used to satisfy the corrected endpoint assertion.

`dev-reload-assertion-probe.mjs` separately demonstrates the navigation failure
mechanism in the old development test. It intentionally holds a locator
evaluation while navigating, expects the original poll to reject, then requires
the replacement locator assertion to survive three navigations. A wrong final
width must still fail. It does not reproduce the natural failure frequency.
Run it directly with Node from this checkout; the retained log records both
browsers passing. The ordinary six-platform acceptance remains a separate gate.

These checks do not close the historical renderer scheduling or documentation
hydration investigations. See the rc.26 release record for qualification and
public-download outcomes.
