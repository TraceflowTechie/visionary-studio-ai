"use client";
import { Copy, Ellipsis, FolderInput, Pencil, RotateCcw, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { IconButton } from "@/components/ui/button";
import { Menu, MenuItem, MenuSeparator, SubMenu } from "@/components/ui/menu";
import type { DesignSummary, Project } from "@/modules/storage";

export interface DesignActions {
  rename: (design: DesignSummary) => void;
  duplicate: (design: DesignSummary) => void;
  toggleStar: (design: DesignSummary) => void;
  moveTo: (design: DesignSummary, projectId: string | null) => void;
  trash: (design: DesignSummary) => void;
  restore: (design: DesignSummary) => void;
  deleteForever: (design: DesignSummary) => void;
}

function Thumbnail({ design, className }: { design: DesignSummary; className: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const { thumbnail } = design;
  useEffect(() => {
    if (!thumbnail || !ref.current) return;
    const url = URL.createObjectURL(thumbnail);
    ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [thumbnail]);
  const ratio = { aspectRatio: `${design.width} / ${design.height}` };
  return thumbnail ? (
    // eslint-disable-next-line @next/next/no-img-element -- a local blob, which next/image cannot optimise
    <img ref={ref} alt="" style={ratio} className={className} />
  ) : (
    <div style={{ ...ratio, width: design.width }} className={`${className} bg-white`} />
  );
}

const edited = (time: number) =>
  new Date(time).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function DesignItem({
  design,
  projects,
  actions,
  layout,
}: {
  design: DesignSummary;
  projects: Project[];
  actions: DesignActions;
  layout: "grid" | "list";
}) {
  const trashed = design.trashedAt !== null;
  const grid = layout === "grid";

  const preview = (
    <div
      className={
        grid
          ? "crop-marks grid h-48 place-items-center"
          : "grid size-14 shrink-0 place-items-center"
      }
    >
      <Thumbnail
        design={design}
        className={`${grid ? "max-h-36 max-w-[calc(100%-2.5rem)]" : "max-h-12 max-w-14"} shadow-[0_1px_5px_rgb(0_0_0/0.3)]`}
      />
    </div>
  );
  const text = (
    <div className="min-w-0 flex-1">
      <h3 className="truncate font-medium">{design.name}</h3>
      <p className="truncate text-xs text-muted tabular-nums first-letter:uppercase">
        {design.pageCount > 1 && `${design.pageCount} pages, `}
        {!grid && `${design.width} × ${design.height}, `}
        edited {edited(design.updatedAt)}
      </p>
    </div>
  );
  const controls = trashed ? (
    <>
      <IconButton label={`Restore ${design.name}`} onClick={() => actions.restore(design)}>
        <RotateCcw />
      </IconButton>
      <IconButton label={`Delete ${design.name} permanently`} onClick={() => actions.deleteForever(design)}>
        <Trash2 className="text-danger" />
      </IconButton>
    </>
  ) : (
    <>
      <IconButton
        label={design.starred ? `Remove star from ${design.name}` : `Star ${design.name}`}
        onClick={() => actions.toggleStar(design)}
      >
        <Star className={design.starred ? "fill-marigold text-marigold" : ""} />
      </IconButton>
      <Menu
        trigger={
          <IconButton label={`Actions for ${design.name}`}>
            <Ellipsis />
          </IconButton>
        }
      >
        <MenuItem onSelect={() => actions.rename(design)}>
          <Pencil /> Rename
        </MenuItem>
        <MenuItem onSelect={() => actions.duplicate(design)}>
          <Copy /> Duplicate
        </MenuItem>
        {(projects.length > 0 || design.projectId) && (
          <SubMenu
            label={
              <>
                <FolderInput /> Move to project
              </>
            }
          >
            {projects.map((project) => (
              <MenuItem
                key={project.id}
                disabled={project.id === design.projectId}
                onSelect={() => actions.moveTo(design, project.id)}
              >
                {project.name}
              </MenuItem>
            ))}
            {design.projectId && (
              <MenuItem onSelect={() => actions.moveTo(design, null)}>Remove from project</MenuItem>
            )}
          </SubMenu>
        )}
        <MenuSeparator />
        <MenuItem danger onSelect={() => actions.trash(design)}>
          <Trash2 /> Move to trash
        </MenuItem>
      </Menu>
    </>
  );

  const body = (
    <>
      {preview}
      {grid ? null : text}
    </>
  );
  const link = grid ? "block rounded-md" : "flex min-w-0 flex-1 items-center gap-4 rounded-md";
  return (
    <li
      data-testid="design"
      className={grid ? "min-w-0" : "flex items-center gap-3 border-b border-line bg-surface px-3 py-2 first:rounded-t-md last:rounded-b-md last:border-0"}
    >
      {trashed ? (
        <div className={link}>{body}</div>
      ) : (
        <Link href={`/editor/${design.id}`} aria-label={`Open ${design.name}`} className={link}>
          {body}
        </Link>
      )}
      {grid ? (
        <div className="mt-2 flex items-center gap-1">
          {text}
          {controls}
        </div>
      ) : (
        <div className="flex">{controls}</div>
      )}
    </li>
  );
}
