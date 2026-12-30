"use client";
import { Clock, Ellipsis, Folder, FolderPlus, LayoutGrid, List, Pencil, Plus, Search, Star, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { BrandMark } from "@/components/brand";
import { ThemeButton } from "@/components/theme-button";
import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog, NameDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Menu, MenuItem } from "@/components/ui/menu";
import { toast, toastError } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { cloneDocument, createDocument } from "@/modules/document";
import { DESIGN_FILE_EXTENSION, importDesignFile } from "@/modules/export";
import { getStorage, type DesignSummary, type Project } from "@/modules/storage";
import { CreateDialog } from "./create-dialog";
import { DesignItem, type DesignActions } from "./design-item";
import { PRESETS, type Preset } from "./presets";
import { useLibrary } from "./use-library";

type DialogState =
  | { kind: "create" }
  | { kind: "rename-design"; design: DesignSummary }
  | { kind: "delete-design"; design: DesignSummary }
  | { kind: "empty-trash"; ids: string[] }
  | { kind: "new-project" }
  | { kind: "rename-project"; project: Project }
  | { kind: "delete-project"; project: Project };

async function duplicateDesign(design: DesignSummary) {
  const { designs } = getStorage();
  const loaded = await designs.load(design.id);
  if (!loaded) throw new Error("This design no longer exists.");
  if (!loaded.result.ok) throw new Error(loaded.result.message);
  const copy = cloneDocument(loaded.result.document, `${design.name} copy`.slice(0, 200));
  await designs.create(copy, design.projectId);
  if (design.thumbnail) await designs.setThumbnail(copy.id, design.thumbnail, 1);
}

function NavLink({ href, current, icon, children }: { href: string; current: boolean; icon: ReactNode; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex w-full min-w-0 items-center gap-2.5 rounded-md px-2.5 py-2 [&_svg]:size-4 [&_svg]:shrink-0",
        current ? "bg-accent-soft font-medium" : "hover:bg-raised",
      )}
    >
      {icon}
      <span className="truncate">{children}</span>
    </Link>
  );
}

/** Common sizes drawn as sheets at one shared scale, so their real proportions can be compared. */
function PresetShelf({ onCreate }: { onCreate: (preset: Preset) => void }) {
  return (
    <section aria-labelledby="start-heading" className="mb-9">
      <h2 id="start-heading" className="mb-3 font-display text-base font-semibold">
        Start with a size
      </h2>
      <ul className="flex items-end gap-6 overflow-x-auto rounded-lg border border-line bg-surface px-6 pt-6 pb-4">
        {PRESETS.map((preset) => (
          <li key={preset.name} className="shrink-0">
            <button onClick={() => onCreate(preset)} className="group flex flex-col items-center gap-3 rounded-md">
              <span
                style={{ width: preset.width / 20, height: preset.height / 20 }}
                className="block border border-muted bg-raised transition-colors group-hover:border-accent group-hover:bg-accent-soft"
              />
              <span className="text-center">
                <span className="block font-medium">{preset.name}</span>
                <span className="block text-xs text-muted tabular-nums">
                  {preset.width} × {preset.height}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Dashboard() {
  const router = useRouter();
  const params = useSearchParams();
  const { library, failed, change } = useLibrary();
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [query, setQuery] = useState("");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const fileInput = useRef<HTMLInputElement>(null);

  const designs = library?.designs ?? [];
  const projects = library?.projects ?? [];
  const project = projects.find((p) => p.id === params.get("project"));
  const view = project ? "project" : params.get("view") === "starred" ? "starred" : params.get("view") === "trash" ? "trash" : "all";
  const title = { project: project?.name, starred: "Starred", trash: "Trash", all: "Your designs" }[view];

  const inView = designs.filter((d) => {
    if (view === "trash") return d.trashedAt !== null;
    if (d.trashedAt !== null) return false;
    if (view === "starred") return d.starred;
    return view === "project" ? d.projectId === project?.id : true;
  });
  const needle = query.trim().toLocaleLowerCase();
  const shown = inView.filter((d) => d.name.toLocaleLowerCase().includes(needle));

  const create = async (preset: Preset) => {
    try {
      const document = createDocument(preset.name, preset.width, preset.height);
      await getStorage().designs.create(document, project?.id ?? null);
      router.push(`/editor/${document.id}`);
    } catch (error) {
      toastError(error);
    }
  };

  const store = getStorage;
  const actions: DesignActions = {
    rename: (design) => setDialog({ kind: "rename-design", design }),
    deleteForever: (design) => setDialog({ kind: "delete-design", design }),
    duplicate: (design) => void change(() => duplicateDesign(design)),
    toggleStar: (design) => void change(() => store().designs.update(design.id, { starred: !design.starred })),
    moveTo: (design, projectId) => void change(() => store().designs.update(design.id, { projectId })),
    restore: (design) => void change(() => store().designs.update(design.id, { trashedAt: null })),
    trash: (design) =>
      void change(async () => {
        await store().designs.update(design.id, { trashedAt: Date.now() });
        toast("Moved to trash");
      }),
  };

  const emptyMessage = needle
    ? `No designs match "${query.trim()}".`
    : {
        all: "No designs yet. Choose a size above to make your first one.",
        starred: "Star a design to find it here quickly.",
        trash: "Trash is empty.",
        project: "This project is empty. Create a design here, or move one in from its menu.",
      }[view];

  const close = () => setDialog(null);
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-5 border-line bg-surface p-4 max-md:border-b md:sticky md:top-0 md:h-dvh md:w-60 md:border-r">
        <div className="flex items-center gap-2.5 px-1">
          <BrandMark className="size-8" />
          <span className="font-display text-base leading-tight font-semibold">Visionary Studio</span>
        </div>
        <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>
          <Plus /> Create a design
        </Button>
        <nav aria-label="Library" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          <NavLink href="/" current={view === "all"} icon={<Clock />}>
            Your designs
          </NavLink>
          <NavLink href="/?view=starred" current={view === "starred"} icon={<Star />}>
            Starred
          </NavLink>
          <NavLink href="/?view=trash" current={view === "trash"} icon={<Trash2 />}>
            Trash
          </NavLink>
          <div className="mt-5 mb-1 flex items-center justify-between pl-2.5">
            <h2 className="font-medium text-muted">Projects</h2>
            <IconButton label="New project" onClick={() => setDialog({ kind: "new-project" })}>
              <FolderPlus />
            </IconButton>
          </div>
          {projects.map((p) => (
            <div key={p.id} className="flex items-center">
              <NavLink href={`/?project=${p.id}`} current={p.id === project?.id} icon={<Folder />}>
                {p.name}
              </NavLink>
              <Menu
                trigger={
                  <IconButton label={`Actions for project ${p.name}`}>
                    <Ellipsis />
                  </IconButton>
                }
              >
                <MenuItem onSelect={() => setDialog({ kind: "rename-project", project: p })}>
                  <Pencil /> Rename
                </MenuItem>
                <MenuItem danger onSelect={() => setDialog({ kind: "delete-project", project: p })}>
                  <Trash2 /> Delete project
                </MenuItem>
              </Menu>
            </div>
          ))}
        </nav>
        <p className="px-1 text-xs text-muted max-md:hidden">
          Designs are saved in this browser only. To keep a backup, download the design file from the editor.
        </p>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 md:px-8">
        <header className="mb-7 flex flex-wrap items-center gap-2">
          <h1 className="mr-auto min-w-0 truncate font-display text-2xl font-semibold">{title}</h1>
          <label className="relative w-full sm:w-64">
            <span className="sr-only">Search designs</span>
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted" />
            <Input type="search" placeholder="Search by name" className="pl-8" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <Button onClick={() => fileInput.current?.click()}>
            <Upload /> Import
          </Button>
          <input
            ref={fileInput}
            type="file"
            hidden
            data-testid="import-design"
            accept={DESIGN_FILE_EXTENSION}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              void change(async () => {
                await importDesignFile(file);
                toast("Design imported");
              });
            }}
          />
          <IconButton label="Grid view" aria-pressed={layout === "grid"} onClick={() => setLayout("grid")}>
            <LayoutGrid />
          </IconButton>
          <IconButton label="List view" aria-pressed={layout === "list"} onClick={() => setLayout("list")}>
            <List />
          </IconButton>
          <ThemeButton />
        </header>

        {view === "all" && !needle && <PresetShelf onCreate={(preset) => void create(preset)} />}

        <section aria-label="Designs">
          {view === "all" && !needle && shown.length > 0 && (
            <h2 className="mb-3 font-display text-base font-semibold">Recent</h2>
          )}
          {view === "trash" && inView.length > 0 && (
            <div className="mb-4 flex justify-end">
              <Button onClick={() => setDialog({ kind: "empty-trash", ids: inView.map((d) => d.id) })}>Empty trash</Button>
            </div>
          )}
          {failed ? (
            <p role="alert" className="py-10 text-center">
              Your designs could not be read. Check that this browser allows sites to store data, then reload the page.
            </p>
          ) : !library ? (
            <p className="py-10 text-center text-muted">Loading designs…</p>
          ) : shown.length === 0 ? (
            <p className="py-10 text-center text-muted">{emptyMessage}</p>
          ) : (
            <ul className={layout === "grid" ? "grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-6" : "rounded-md border border-line"}>
              {shown.map((design) => (
                <DesignItem key={design.id} design={design} projects={projects} actions={actions} layout={layout} />
              ))}
            </ul>
          )}
        </section>
      </main>

      {dialog?.kind === "create" && <CreateDialog onClose={close} onCreate={(preset) => void create(preset)} />}
      {dialog?.kind === "rename-design" && (
        <NameDialog
          title="Rename design"
          label="Name"
          action="Rename"
          initial={dialog.design.name}
          onClose={close}
          onSubmit={(name) => void change(() => store().designs.rename(dialog.design.id, name))}
        />
      )}
      {dialog?.kind === "delete-design" && (
        <ConfirmDialog
          title="Delete permanently?"
          description={`"${dialog.design.name}" and the images only it uses will be deleted. This cannot be undone.`}
          action="Delete permanently"
          onClose={close}
          onConfirm={() => void change(() => store().designs.delete(dialog.design.id))}
        />
      )}
      {dialog?.kind === "empty-trash" && (
        <ConfirmDialog
          title="Empty trash?"
          description={`${dialog.ids.length === 1 ? "1 design" : `${dialog.ids.length} designs`} will be permanently deleted. This cannot be undone.`}
          action="Empty trash"
          onClose={close}
          onConfirm={() =>
            void change(async () => {
              for (const id of dialog.ids) await store().designs.delete(id);
            })
          }
        />
      )}
      {dialog?.kind === "new-project" && (
        <NameDialog
          title="New project"
          label="Project name"
          action="Create project"
          onClose={close}
          onSubmit={(name) => void change(() => store().projects.create(name))}
        />
      )}
      {dialog?.kind === "rename-project" && (
        <NameDialog
          title="Rename project"
          label="Project name"
          action="Rename"
          initial={dialog.project.name}
          onClose={close}
          onSubmit={(name) => void change(() => store().projects.rename(dialog.project.id, name))}
        />
      )}
      {dialog?.kind === "delete-project" && (
        <ConfirmDialog
          title="Delete this project?"
          description={`"${dialog.project.name}" will be deleted. Its designs are kept.`}
          action="Delete project"
          onClose={close}
          onConfirm={() => void change(() => store().projects.delete(dialog.project.id))}
        />
      )}
    </div>
  );
}
