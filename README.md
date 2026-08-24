# FontMaster

Draw, trace, and export your own fonts — a cross-platform type design app for macOS and Windows.

- **Vector glyph editor** — pen tool, point selection, quadratic curves, whole-shape move/scale, undo/redo.
- **Reference tracing** — a faint outline of the current character from your system font, as a guide.
- **Import** — SVG files, or draw a font on paper: print a template, photograph it, and the app traces each box into vector glyphs.
- **Built-in shapes** and a one-click **Smooth** tool for rounding sharp corners into curves.
- **Export** to a real OpenType (`.otf`) font.

Projects autosave to disk and reload on launch.

## Download

Grab the latest build for your platform from the [Releases page](https://github.com/MihailKashintsev/FontMaster/releases/latest). The app checks for updates on launch.

## Development

```bash
npm install
npm run tauri dev
```

Requires [Node.js](https://nodejs.org) and the [Rust toolchain](https://www.rust-lang.org/tools/install) (see the [Tauri prerequisites](https://tauri.app/start/prerequisites/)).

To build a release locally:

```bash
npm run tauri build
```

## Releasing

Push a tag matching `v*` (e.g. `v0.2.0`) and the [release workflow](.github/workflows/release.yml) builds macOS (universal) and Windows installers, publishes a GitHub Release, and updates the auto-updater manifest — no local build needed.
