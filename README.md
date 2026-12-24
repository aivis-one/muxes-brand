# muxes-brand

The brand of Muxes: its name and its look, as data. The core of the product is
neutral; a server puts this brand over it, both parts at one tag, and a new
version of the brand needs no new build of the core.

```
skin/primer-package.yaml      schema: 1, contract: "1.0"
skin/tokens/*.tokens.json     colors, fonts and sizes: W3C DTCG tokens
skin/assets/logo.svg          the logo
texts/primer-package.yaml     schema: 1, contract: "1.0"
texts/ui/ru.json              the texts: {"key": "text"}
```

- **skin** -- each token becomes a CSS custom property of the page:
  `color.brand.primary` is `--color-brand-primary`. `color.brand.primary`,
  `color.surface`, `color.text`, `font.family.base` and `assets/logo.svg` are
  required. The look is neutral for now.
- **texts** -- `title` is the name of the product, on the page and in the
  browser's tab. A text that is not here is the core's own. The product speaks
  Russian; another language is refused.

A package is data: a script, HTML, a link out of an SVG or an executable file is
refused.

## Checks

`node ci/check.mjs <package.js>` checks both packages with the module that checks
them on a server, `frontend/nginx/package.js` of
[primer-blank](https://github.com/inzoddwetrust/primer-blank); with `--selftest`
planted defects must be refused, each for its own reason. CI runs both on every
push.

## Release

The version is the tag `vX.Y.Z`, and the button alone makes it: Actions ->
**release** -> **Run workflow** on `main`, the version as `X.Y.Z`. A tag `v*` made
any other way turns the workflow **tag** red.

## Where it comes from

- The form of the packages: VELO2026-app/primer-blank-brand@c40b5ff.
- The logo and the module of the check: inzoddwetrust/primer-blank@90fb12e.
- The button, `.github/release.py`, `.github/workflows/release.yml` and
  `.github/workflows/tag.yml`: VELO2026-app/velpay@283fa71, byte for byte; their
  comments speak of the repositories they came from.
