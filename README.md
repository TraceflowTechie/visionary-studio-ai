# Visionary Studio AI

A browser-based graphic design editor. It has a dashboard, a multi-page design editor with image cropping, frames, filters, shadows, curved and outlined text, grouping and guides, automatic saving in the browser, and PNG and JPG export.

There are no accounts, servers or AI features yet. See `FEATURE_TRACKER.md` for what works and `ROADMAP.md` for what comes next.

## Run it

Requires Node.js 22.12 or newer.

```
npm install
npm run dev
```

Open http://localhost:3000.

## Check it

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Type check |
| `npm run lint` | Lint, including module boundary rules |
| `npm test` | Unit tests |
| `npm run build` | Production build |
| `npm run test:e2e` | Browser tests against the production build (build first) |

Browser tests use the installed Google Chrome, plus Firefox and WebKit from `npx playwright install firefox webkit`. To run one browser: `npm run test:e2e -- --project=chrome`.

## Keyboard shortcuts

On a Mac, use Cmd in place of Ctrl.

| Keys | Action |
| --- | --- |
| Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y | Undo, redo |
| Ctrl+C, X, V, D | Copy, cut, paste, duplicate |
| Ctrl+A, Esc | Select all, select none |
| Ctrl+G, Ctrl+Shift+G | Group, ungroup |
| Double-click in a group | Select one element inside it |
| Shift+R | Show or hide rulers and guides |
| Delete | Delete |
| Arrow keys, with Shift | Move by 1, by 10 |
| Page Up, Page Down | Previous page, next page |
| Enter or double-click | Edit the selected text, or crop the selected image |
| Enter or Esc while cropping | Finish cropping |
| Ctrl+] and Ctrl+[, with Alt | Forward and backward, to front and back |
| Ctrl+wheel, Ctrl + and -, Ctrl+0 | Zoom, fit page |
| Wheel, Space+drag, middle-button drag | Pan |
| While dragging: Shift, Alt | Keep to one direction, turn off snapping |

## Documentation

`claude.md` master instructions, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `ROADMAP.md`, `FEATURE_TRACKER.md`, `TEST_REPORT.md`, `KNOWN_ISSUES.md`, `CHANGELOG.md`, `DEPLOYMENT_GUIDE.md`.
