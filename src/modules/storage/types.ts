import type { DesignDocument, ParseResult } from "@/modules/document";

export interface DesignSummary {
  id: string;
  name: string;
  width: number;
  height: number;
  pageCount: number;
  createdAt: number;
  updatedAt: number;
  starred: boolean;
  projectId: string | null;
  trashedAt: number | null;
  /** Increases with every save; used to detect a design being edited in two places. */
  revision: number;
  thumbnail: Blob | null;
  /** The revision the thumbnail was drawn from. */
  thumbnailRevision: number | null;
}

export interface Project {
  id: string;
  name: string;
  createdAt: number;
}

export interface Asset {
  id: string;
  name: string;
  mimeType: string;
  width: number;
  height: number;
  blob: Blob;
  createdAt: number;
}

export type LoadedDesign = { summary: DesignSummary; result: ParseResult };
export type SummaryPatch = Partial<Pick<DesignSummary, "starred" | "projectId" | "trashedAt">>;

export interface DesignRepository {
  list(): Promise<DesignSummary[]>;
  load(id: string): Promise<LoadedDesign | null>;
  create(document: DesignDocument, projectId?: string | null): Promise<DesignSummary>;
  /** Rejects with ConflictError if the stored revision is not baseRevision. Resolves to the new revision. */
  save(document: DesignDocument, baseRevision: number): Promise<number>;
  rename(id: string, name: string): Promise<void>;
  update(id: string, patch: SummaryPatch): Promise<void>;
  setThumbnail(id: string, thumbnail: Blob, revision: number): Promise<void>;
  /** Permanently deletes a design and any images that only it used. */
  delete(id: string): Promise<void>;
}

export interface ProjectRepository {
  list(): Promise<Project[]>;
  create(name: string): Promise<Project>;
  rename(id: string, name: string): Promise<void>;
  /** Deletes the project only. Its designs are kept, without a project. */
  delete(id: string): Promise<void>;
}

export interface AssetRepository {
  add(asset: Omit<Asset, "id" | "createdAt">): Promise<Asset>;
  get(id: string): Promise<Asset | null>;
}

export interface Storage {
  designs: DesignRepository;
  projects: ProjectRepository;
  assets: AssetRepository;
}

export class ConflictError extends Error {
  constructor() {
    super("This design was changed in another tab.");
    this.name = "ConflictError";
  }
}

export class NotFoundError extends Error {
  constructor() {
    super("This design no longer exists.");
    this.name = "NotFoundError";
  }
}
