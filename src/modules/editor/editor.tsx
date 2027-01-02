"use client";
import { ArrowLeft, Download, Magnet, Maximize, Redo2, Ruler, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BrandMark } from "@/components/brand";
import { ThemeButton } from "@/components/theme-button";
import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toastError } from "@/components/ui/toast";
import { cloneDocument, type DesignDocument } from "@/modules/document";
import { renderThumbnail } from "@/modules/rendering";
import { getStorage, type DesignSummary, type LoadedDesign } from "@/modules/storage";
import { createAutosaver, type SaveStatus } from "./autosave";
import { Canvas } from "./canvas";
import { EditorContext, useEditor, useEditorStore } from "./context";
import { DownloadDialog } from "./download-dialog";
import { Layers } from "./layers";
import { PageStrip } from "./page-strip";
import { Properties } from "./properties";
import { createEditorStore } from "./store";
import { Tools } from "./tools";
import { useShortcuts } from "./use-shortcuts";

const STATUS: Record<SaveStatus, string> = {
  saved: "Saved in this browser",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  error: "Not saved",
  conflict: "Not saved",
  deleted: "Not saved",
};

function DesignName() {
  const store = useEditorStore();
  const name = useEditor((s) => s.history.present.name);
  return (
    <Input
      key={name}
      aria-label="Design name"
      className="h-8 w-56 border-transparent bg-transparent font-display font-semibold hover:border-line"
      maxLength={200}
      defaultValue={name}
      onBlur={(event) => {
        store.getState().run({ type: "rename-document", name: event.target.value });
        event.target.value = store.getState().history.present.name;
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          event.currentTarget.value = name;
          event.currentTarget.blur();
        }
      }}
    />
  );
}

function ViewControls() {
  const store = useEditorStore();
  const zoom = useEditor((s) => s.view.zoom);
  const snapping = useEditor((s) => s.snapping);
  const rulers = useEditor((s) => s.rulers);
  const { zoomTo, fit } = store.getState();
  return (
    <div className="absolute right-4 bottom-4 flex items-center rounded-md border border-line bg-surface p-0.5 shadow-md">
      <IconButton label="Snap to edges and centres" aria-pressed={snapping} onClick={() => store.setState({ snapping: !snapping })}><Magnet /></IconButton>
      <IconButton label="Rulers and guides" shortcut="Shift+R" aria-pressed={rulers} onClick={() => store.setState({ rulers: !rulers })}><Ruler /></IconButton>
      <IconButton label="Zoom out" shortcut="Ctrl -" onClick={() => zoomTo(zoom / 1.25)}><ZoomOut /></IconButton>
      <span className="w-12 text-center tabular-nums" aria-label="Zoom level">{Math.round(zoom * 100)}%</span>
      <IconButton label="Zoom in" shortcut="Ctrl +" onClick={() => zoomTo(zoom * 1.25)}><ZoomIn /></IconButton>
      <IconButton label="Fit page to screen" shortcut="Ctrl 0" onClick={fit}><Maximize /></IconButton>
    </div>
  );
}

function Workspace({ summary, document, onReload }: { summary: DesignSummary; document: DesignDocument; onReload: () => void }) {
  const store = useEditorStore();
  const router = useRouter();
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [downloading, setDownloading] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const canUndo = useEditor((s) => s.history.past.length > 0);
  const canRedo = useEditor((s) => s.history.future.length > 0);
  const current = useEditor((s) => s.history.present);
  const pageId = useEditor((s) => s.pageId);
  useShortcuts();

  const [saver] = useState(() =>
    createAutosaver({
      document,
      revision: summary.revision,
      needsThumbnail: summary.thumbnailRevision !== summary.revision,
      repository: getStorage().designs,
      renderThumbnail: (doc) => renderThumbnail(doc.pages[0]!),
      onStatus: (next, error) => {
        setStatus(next);
        if (next === "error") toastError(error);
      },
    }),
  );

  useEffect(() => {
    const unsubscribe = store.subscribe((state) => saver.update(state.history.present));
    const onHide = () => void (window.document.visibilityState === "hidden" && saver.flush());
    const onUnload = (event: BeforeUnloadEvent) => {
      if (!saver.isDirty()) return;
      void saver.flush();
      event.preventDefault();
    };
    window.document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      unsubscribe();
      window.document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onUnload);
      void saver.flush();
    };
  }, [store, saver]);

  const leave = async () => {
    store.getState().finishEditing();
    if (await saver.flush()) router.push("/");
    else setLeaving(true);
  };
  const saveAsCopy = async () => {
    try {
      const copy = cloneDocument(store.getState().history.present, `${current.name} copy`.slice(0, 200));
      await getStorage().designs.create(copy, summary.projectId);
      router.push(`/editor/${copy.id}`);
    } catch (error) {
      toastError(error);
    }
  };

  const { undo, redo } = store.getState();
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex shrink-0 items-center gap-2 border-b border-line bg-surface px-3 py-2">
        <IconButton label="Back to your designs" onClick={() => void leave()}><ArrowLeft /></IconButton>
        <h1 className="sr-only">Editing {current.name}</h1>
        <BrandMark className="size-7 max-lg:hidden" />
        <DesignName />
        <span role="status" data-testid="save-status" className={status === "error" || status === "conflict" || status === "deleted" ? "font-medium text-danger" : "text-muted"}>
          {STATUS[status]}
        </span>
        {status === "error" && <Button size="sm" onClick={() => void saver.flush()}>Try again</Button>}
        <span className="flex-1" />
        <IconButton label="Undo" shortcut="Ctrl+Z" disabled={!canUndo} onClick={undo}><Undo2 /></IconButton>
        <IconButton label="Redo" shortcut="Ctrl+Shift+Z" disabled={!canRedo} onClick={redo}><Redo2 /></IconButton>
        <ThemeButton />
        <Button variant="primary" onClick={() => setDownloading(true)}><Download /> Download</Button>
      </header>
      {(status === "conflict" || status === "deleted") && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-line bg-raised px-4 py-2.5">
          <p className="flex-1">
            {status === "conflict"
              ? "This design was changed in another tab, so your latest changes here were not saved over it."
              : "This design was deleted in another tab, so your latest changes were not saved."}
          </p>
          {status === "conflict" && <Button size="sm" onClick={onReload}>Discard mine and load the other version</Button>}
          <Button size="sm" variant="primary" onClick={() => void saveAsCopy()}>Save mine as a copy</Button>
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        <Tools />
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="relative flex min-h-0 flex-1">
            <Canvas />
            <ViewControls />
          </div>
          <PageStrip />
        </main>
        <aside aria-label="Properties and layers" className="flex w-72 shrink-0 flex-col border-l border-line bg-surface">
          <div className="min-h-0 overflow-y-auto">
            <Properties />
          </div>
          <Layers />
        </aside>
      </div>
      {downloading && <DownloadDialog document={current} pageId={pageId} onClose={() => setDownloading(false)} />}
      {leaving && (
        <ConfirmDialog
          title="Leave without saving?"
          description="Your latest changes could not be saved and will be lost."
          action="Leave without saving"
          onClose={() => setLeaving(false)}
          onConfirm={() => router.push("/")}
        />
      )}
    </div>
  );
}

function OpenEditor(props: { summary: DesignSummary; document: DesignDocument; onReload: () => void }) {
  const [store] = useState(() => createEditorStore(props.document));
  return (
    <EditorContext value={store}>
      <Workspace {...props} />
    </EditorContext>
  );
}

function Message({ text, children }: { text: string; children?: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-content-center gap-4 p-6 text-center">
      <p className="max-w-md">{text}</p>
      <div className="flex justify-center gap-2">
        {children}
        <Link href="/" className="rounded-md border border-line bg-surface px-3.5 py-2 font-medium hover:bg-raised">Go to your designs</Link>
      </div>
    </main>
  );
}

export default function Editor({ id }: { id: string }) {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ attempt: number; design: LoadedDesign | null; error?: string } | null>(null);
  useEffect(() => {
    let current = true;
    getStorage().designs.load(id).then(
      (design) => current && setLoaded({ attempt, design }),
      () => current && setLoaded({ attempt, design: null, error: "This design could not be read from the browser's storage." }),
    );
    return () => {
      current = false;
    };
  }, [id, attempt]);

  const reload = () => setAttempt((n) => n + 1);
  if (!loaded || loaded.attempt !== attempt) {
    return <p className="grid min-h-dvh place-content-center text-muted">Opening design…</p>;
  }
  if (!loaded.design) {
    return <Message text={loaded.error ?? "This design is not in this browser. It may have been deleted, or made on another device."} />;
  }
  const { summary, result } = loaded.design;
  if (!result.ok) return <Message text={`${result.message} Nothing has been changed or deleted.`} />;
  if (summary.trashedAt !== null) {
    return (
      <Message text={`"${summary.name}" is in the trash. Restore it to keep editing.`}>
        <Button variant="primary" onClick={() => getStorage().designs.update(id, { trashedAt: null }).then(reload, toastError)}>Restore</Button>
      </Message>
    );
  }
  return <OpenEditor key={attempt} summary={summary} document={result.document} onReload={reload} />;
}
