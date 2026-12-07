# p5.studio

A lightweight, fast, browser-based creative coding editor for **p5.js** (`2.4.0`), built with React, TypeScript, Vite, Tailwind CSS v4, and CodeMirror 6.

`p5.studio` runs entirely in the browser—sketches execute inside a sandboxed `iframe` against a locally bundled `p5.min.js`, and projects are persisted locally in IndexedDB with zero backend required.

---

## Features

- **CodeMirror 6 Editor**
  - VS Code-inspired Dark Modern and Light themes
  - Syntax highlighting for JavaScript, HTML, CSS, and JSON
  - Code folding, line numbers, bracket matching, active-line highlight, and optional canvas minimap
  - Custom Find & Replace bar (`Ctrl+F` / `Ctrl+H`) with live match counts
  - Built-in code formatting (`Shift+Alt+F`) powered by lazy-loaded `js-beautify`
- **Intelligent `p5.js` Autocomplete & Parameter Docs**
  - Parsed directly from `node_modules/p5/types/p5.d.ts` (`p5@2.4.0`): **698** global symbols (**502** functions/lifecycle hooks, **142** constants, **54** system variables), **25** `p5.*` classes (**519** members), and **68** factory-return-type mappings
  - VS Code-style colored completion icons, variable/instance-mode type inference, and `Tab` completion acceptance
  - Toggleable parameter documentation tooltip (`Ctrl+Space` inside parentheses or `Ctrl+Shift+Space`, auto-hides after 4s or on `Esc`)
- **Sandboxed Live Preview**
  - Executes sketches inside `<iframe sandbox="allow-scripts">` (without `allow-same-origin`)
  - Loads locally bundled `p5.min.js` served from `/vendor/p5.min.js`
  - Play / Pause / Resume (`Ctrl+Enter`), Stop, Restart, Fullscreen preview, and Open in New Tab (clean standalone preview)
  - Supports running either the full project via `index.html` script order or the currently active JavaScript tab directly
  - Captures `console.log`, `warn`, `error`, and runtime errors via `postMessage` into the integrated Terminal panel
- **Virtual File Explorer & Multi-File Projects**
  - Toggleable, mouse-resizable File Explorer sidebar (hidden by default)
  - Create folders and files of any extension, rename, move/drag-and-drop, delete, and multi-file import from local device
  - Virtual `fetch` and `p5.prototype.loadImage` asset resolution for imported images, JSON, text, and shaders
  - Helpers to link/unlink scripts inside `index.html` so classes and modules across files work together
- **Local Persistence & Export**
  - Automatic project and preference storage in IndexedDB (`p5studio_db`) with in-memory fallback
  - Starter templates, single-file download, JSON project export/import, and `.zip` bundle export via `jszip`
  - Resizable File Explorer and 50/50 editor/preview split pane (remembered across sessions)

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| UI Framework | React `19.3.1`, TypeScript `7.0.2` |
| Build Tool | Vite `8.4.1` |
| Styling | Tailwind CSS `4.3.5` (`@tailwindcss/vite`) |
| Code Editor | CodeMirror 6 (`@codemirror/*`) |
| Creative Coding Runtime | `p5` `2.4.0` |
| State Management | Zustand `5.1.0` |
| Icons | `lucide-react` `1.88.0` |
| Persistence & Export | IndexedDB, `jszip` `3.10.1`, `js-beautify` `1.15.4` |
| Testing | Vitest `5.1.2`, `@testing-library/react`, `fake-indexeddb` |

---

## Project Structure

```text
p5editor/
├── scripts/
│   └── generate-p5-api.mjs        # Parses p5.d.ts into generated autocomplete metadata
├── src/
│   ├── app/                       # Root application & WorkspaceLayout
│   ├── components/                # HeaderBar, FileExplorer, FileTabs, FindReplaceBar,
│   │                              # ConsolePanel, ProjectManagerModal, SettingsModal, InfoModal
│   ├── editor/                    # CodeMirror themes, minimap, formatter, shortcuts,
│   │   └── autocomplete/          # p5 API loader, completion source, signature tooltip
│   ├── p5/
│   │   ├── api-metadata/          # Generated p5-api.generated.json (lazy-loaded)
│   │   └── sandbox/               # SandboxFrame & iframe srcdoc / standalone HTML builders
│   ├── services/                  # IndexedDB storage, templates, index.html linker, ZIP/JSON export
│   └── stores/                    # Zustand stores (project, settings, runtime)
├── tests/                         # Vitest unit & integration test suites
├── package.json
└── vite.config.ts                 # Manual chunks + local /vendor/p5.min.js asset plugin
```

---

## Getting Started

### Prerequisites

- **Node.js**: `^20.19.0 || >=22.12.0` (required by Vite `8.4.1`)
- **npm**

### Installation & Local Development

```bash
npm install
npm run dev
```

Open the local URL printed by Vite in your browser.

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Vite development server |
| `npm run build` | Type-checks with `tsc -b` and builds production assets into `dist/` |
| `npm run preview` | Serves the production `dist/` build locally |
| `npm test` | Runs the Vitest unit/integration suite (`vitest run`) |
| `npm run test:watch` | Runs Vitest in watch mode |
| `npm run generate:p5-api` | Regenerates `src/p5/api-metadata/p5-api.generated.json` from `node_modules/p5/types/p5.d.ts` |

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+Enter` | Run / Pause / Resume sketch |
| `Ctrl+S` | Save project |
| `Ctrl+Space` | Trigger autocomplete (or toggle call docs inside parentheses) |
| `Ctrl+Shift+Space` | Toggle function parameter documentation |
| `Tab` | Accept autocomplete suggestion |
| `Ctrl+F` / `Ctrl+H` | Toggle Find / Replace bar |
| `Ctrl+/` | Toggle line comment |
| `Shift+Alt+F` | Format current file |
| `Shift+Alt+Down` / `Up` | Copy line down / up |
| `Alt+Up` / `Down` | Move line up / down |
| `Ctrl+Z` / `Ctrl+Y` / `Ctrl+Shift+Z` | Undo / Redo |
| `Esc` | Dismiss tooltip / exit fullscreen |

*(Note: `F11` is intentionally unbound to avoid conflicting with browser fullscreen controls.)*

---

## Multi-File Projects & Execution Modes

Projects include `index.html`, `style.css`, and `sketch0.js` by default:

- **`index.html` mode**: Runs files in the script order defined in `index.html`, allowing classes and helpers in additional `.js` files to be shared across your sketch. Helper scripts linked through the File Explorer are inserted before `sketch0.js`.
- **Active Tab mode**: Runs only the currently active JavaScript tab directly for quick isolated experiments.

---

## Deployment (Static Hosting)

Because everything runs client-side with zero backend dependencies, `p5.studio` can be deployed to any static hosting provider (such as **Netlify**, **Vercel**, **Cloudflare Pages**, or **GitHub Pages**).

### Example: Netlify

- **Build command:** `npm run build`
- **Publish directory:** `dist`

The Vite plugin `p5VendorAssetPlugin()` automatically copies `node_modules/p5/lib/p5.min.js` to `dist/vendor/p5.min.js` during `npm run build` and respects Vite's `BASE_URL`.

---

## Testing

Run the test suite with:

```bash
npm test
```

Test suites cover p5 API metadata generation, CodeMirror autocomplete & signature behavior, sandbox HTML generation & run planning, and IndexedDB storage/export flows.

---

## Known Limitations

- **Client-only storage**: Projects and settings live in the browser's IndexedDB (`p5studio_db`). Clearing browser site data deletes unsaved exports; use `.json` or `.zip` export for backups.
- **`p5.sound` not bundled**: Only core `p5@2.4.0` is bundled locally at `/vendor/p5.min.js`. External addons such as `p5.sound` require adding an external `<script>` tag inside `index.html`.
