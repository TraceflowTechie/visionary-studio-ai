import { CURRENT_SCHEMA_VERSION, documentSchema, type DesignDocument } from "./schema";

type RawDocument = Record<string, unknown>;
/** Key N upgrades a document from version N to N + 1. Never edit one after release; add another. */
export type Migrations = Record<number, (doc: RawDocument) => RawDocument>;

const migrations: Migrations = {};

export type ParseResult =
  | { ok: true; document: DesignDocument }
  | { ok: false; reason: "newer-version" | "invalid"; message: string };

const invalid = (message: string): ParseResult => ({ ok: false, reason: "invalid", message });

export function migrate(raw: RawDocument, from: number, to: number, table: Migrations): RawDocument {
  let doc = raw;
  for (let version = from; version < to; version++) {
    const step = table[version];
    if (!step) throw new Error(`No migration from version ${version}`);
    doc = { ...step(doc), schemaVersion: version + 1 };
  }
  return doc;
}

/** Upgrades and validates stored or imported data. Never modifies its input. */
export function parseDocument(raw: unknown): ParseResult {
  if (typeof raw !== "object" || raw === null) return invalid("This is not a design document.");
  const version = (raw as RawDocument).schemaVersion;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    return invalid("The design has no valid format version.");
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    return {
      ok: false,
      reason: "newer-version",
      message: "This design was saved by a newer version of Visionary Studio.",
    };
  }
  try {
    const result = documentSchema.safeParse(
      migrate(raw as RawDocument, version, CURRENT_SCHEMA_VERSION, migrations),
    );
    if (result.success) return { ok: true, document: result.data };
    const issue = result.error.issues[0];
    return invalid(`The design data is damaged (${issue?.path.join(".") || "document"}: ${issue?.message}).`);
  } catch {
    return invalid("The design could not be upgraded to the current format.");
  }
}
