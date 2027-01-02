# Database schema

## Current: IndexedDB in the browser

Database `visionary-studio`, version 1. Defined in `src/modules/storage/indexeddb.ts`; types in `src/modules/storage/types.ts`. Every store uses `id` as its key.

| Store | Contents |
| --- | --- |
| `designs` | Summary: name, width, height, pageCount, createdAt, updatedAt, starred, projectId, trashedAt, revision, thumbnail, thumbnailRevision |
| `documents` | `{ id, data }`, where `data` is the versioned design JSON described in `ARCHITECTURE.md` |
| `projects` | id, name, createdAt |
| `assets` | id, name, mimeType, width, height, file, createdAt |

Images and thumbnails are stored as `{ type, bytes }`, not as Blobs, because Safari can refuse to store Blobs.

`width` and `height` are those of the first page. `pageCount` is missing from designs last saved by version 0.1.0 and is then read as 1.

Rules:

- A design's summary and document share an ID and are written in one transaction.
- A save must state the `revision` it is based on. If the stored revision differs, the save is refused.
- `trashedAt` set means the design is in the trash. Only permanent deletion removes data.
- Permanent deletion also removes images that no other design uses.
- Deleting a project keeps its designs.

To change the stores, raise the version passed to `openDB` and add an upgrade step. To change the document format, raise `CURRENT_SCHEMA_VERSION` and add a migration in `src/modules/document/migrations.ts`. Never edit a released migration. The current document format is version 3; documents are upgraded when opened and stored in the new format at the next save.

## Proposed: PostgreSQL (not implemented, needs approval)

| Table | Main columns |
| --- | --- |
| `profiles` | id (auth user), display_name |
| `projects` | id, owner_id, name, created_at |
| `designs` | id, owner_id, project_id, name, width, height, document (jsonb), revision, starred, trashed_at, created_at, updated_at |
| `assets` | id, owner_id, name, mime_type, width, height, storage_path, created_at |
| `design_assets` | design_id, asset_id |

Row-level security limits every row to its `owner_id`. Image files and thumbnails go in private object storage, not in the database.
