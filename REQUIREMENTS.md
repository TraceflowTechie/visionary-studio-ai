# Product Requirements: Visionary Studio AI

Status: draft, awaiting approval. The master instructions in `claude.md` take precedence over this file.

## 1. Purpose

A browser-based design platform that lets people without design training produce high-quality visual content. Canva is the functional benchmark. The interface, brand, templates and code are original.

## 2. Users

| User | Main need |
| --- | --- |
| Small business owner | Posters, social posts and cards without hiring a designer |
| Content creator | Fast output in many sizes |
| Teacher or student | Presentations, certificates, infographics |
| Marketing team (later) | Brand consistency, sharing, approvals |

Text must work in English, Tamil and Hindi.

## 3. Phase 1 scope

### Dashboard
- D1 Create a design from a preset size or custom dimensions
- D2 List recent designs with real thumbnails, in grid or list view
- D3 Search by name
- D4 Rename, duplicate, star
- D5 Move to trash, restore, delete permanently (with confirmation)
- D6 Group designs into projects
- D7 Light and dark modes

### Editor
- E1 Add and edit text: font, size, weight, style, colour, alignment, line and letter spacing
- E2 Upload images (PNG, JPG, WEBP), validated by content and size
- E3 Shapes: rectangle, ellipse, triangle, star, line, arrow
- E4 Select, multi-select, drag, resize, rotate
- E5 Layers panel: reorder, hide, lock, rename
- E6 Undo and redo; one gesture is one step
- E7 Copy, paste, duplicate, delete, arrow-key nudge
- E8 Zoom, pan, fit to screen
- E9 Opacity, fill, stroke, background colour
- E10 Snapping to page and element edges and centres

### Persistence and export
- P1 Autosave to the browser with a visible save state
- P2 Reopen a design with nothing lost
- P3 Download and import a design file as a backup
- X1 Export PNG (optionally transparent) and JPG (adjustable quality) at 1x, 2x or 3x

## 4. Non-functional requirements

- Editor stays responsive with 200 elements on a page
- Every control visible in the interface works
- Keyboard access and visible focus in all panels and dialogs; WCAG AA contrast
- Current Chrome, Edge, Firefox and Safari; desktop first
- Saved documents remain readable after schema changes
- No secrets in the repository; only permissively licensed dependencies and assets

## 5. Phase 1 acceptance criteria

1. Every requirement in section 3 has a passing automated test, or a recorded manual check where automation is impractical.
2. A design containing text, an image and shapes survives a full page reload unchanged.
3. Exported pixel dimensions equal page size times scale, and content matches the canvas.
4. Type check, lint, unit tests, browser tests and production build all pass.
5. Known limitations are listed in `KNOWN_ISSUES.md`.

## 6. Not in Phase 1

Cloud accounts and sync, multipage interface, template library, brand kits, PDF/SVG/PPTX/video export, AI features, collaboration, payments. See `ROADMAP.md`.
