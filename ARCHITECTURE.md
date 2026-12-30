# Architecture

Status: proposed, awaiting approval. Nothing here is implemented yet.

## 1. Governing principle

The design document is plain, versioned JSON and is the only source of truth. The canvas, layers panel, thumbnails and exports are all produced from it. The canvas library never owns design data, so it can be replaced, and saved designs do not depend on it.

## 2. Stack

| Concern | Choice | Reason |
| --- | --- | --- |
| Application | Next.js 16, React 19, TypeScript | One codebase for interface and future API |
| Styling | Tailwind CSS 4, shadcn/ui, Lucide | Component source lives in the repo and is accessible |
| Canvas | Konva with react-konva | See section 3 |
| State | Zustand | Small; works outside React for tests |
| Validation | Zod | Checks documents on load and import |
| Local storage | IndexedDB through `idb` | Holds image blobs; localStorage is too small |
| Tests | Vitest, Playwright | Unit and real-browser coverage |

All are free under MIT, ISC or Apache-2.0 licences. TypeScript 7 is very recent: if Next.js or the lint tooling does not support it, pin the newest supported version.

## 3. Fabric.js or Konva.js

| Criterion | Fabric.js 7 | Konva 10 |
| --- | --- | --- |
| React integration | Manual synchronisation | Official react-konva |
| Source of truth | Fabric's own object model | Our JSON, rendered as components |
| Undo and future CRDT collaboration | Must reconcile two models | Follows from document state |
| On-canvas text editing | Built in | We build a textarea overlay |
| SVG export | Built in | We write a serializer (Phase 2) |
| Resize and rotate handles | Built in | Built in (Transformer) |

Decision: Konva. The cost is building text editing and SVG export ourselves. The benefit is a single document model for undo, storage, export and collaboration.

## 4. Modules

```
src/
  app/                 routes: dashboard, editor/[id]
  components/ui/       shared interface components
  modules/
    document/          schema, migrations, commands (no React or Konva)
    editor/            editor state, canvas, panels, shortcuts
    rendering/         document to Konva nodes, shared by editor and export
    export/            PNG, JPG, design file
    storage/           repository interfaces and IndexedDB implementation
    assets/            image validation and blob handling
    dashboard/         design list, projects, trash
tests/
  unit/  e2e/
```

Rules: `document` imports no other module. Interface code reaches storage only through its interfaces. Modules for AI, brand, collaboration, billing and administration are added in their own phases, not stubbed now.

## 5. Document format

```
DesignDocument { schemaVersion, id, name, pages[] }
Page           { id, width, height, background, elements[] }   // order = layer order
Element        { id, type, name, x, y, width, height, rotation, opacity, locked, hidden, ... }
```

- `pages` is an array from the start, so multipage support needs no format change.
- Images are referenced by asset ID, never embedded in the document.
- Loading runs migrations in sequence to the current version, then validates.
- A document that fails validation, or was written by a newer version, is left untouched and reported.

## 6. Editing and undo

Every change is a command applied to the document. Drags and slider movements are grouped into one undo step. Selection, zoom and panel state are not part of history.

## 7. Persistence

`DesignRepository`, `ProjectRepository` and `AssetRepository` are asynchronous interfaces. Phase 1 implements them with IndexedDB. A later Supabase implementation replaces them without changes to the editor.

Limits: data stays in one browser profile, and clearing site data deletes it. Design file download is the Phase 1 backup.

## 8. Security

Uploads are checked by file signature, size and decoded dimensions. SVG upload is excluded in Phase 1 because SVG can carry scripts. Imported design files are validated before use. There is no login in Phase 1, and the interface will not imply one.
