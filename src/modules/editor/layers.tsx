"use client";
import { Eye, EyeOff, Group, Image, Lock, LockOpen, Minus, Pencil, Shapes, Type } from "lucide-react";
import { memo, useRef, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { unitsOf, type DesignElement } from "@/modules/document";
import { useEditor, useEditorStore } from "./context";
import { pageOf } from "./store";

const ICONS = { text: Type, image: Image, shape: Shapes, line: Minus };

/** Takes only what it shows, so moving or resizing elements does not redraw the list. */
const LayerRow = memo(function LayerRow({
  id,
  type,
  name,
  text,
  hidden,
  locked,
  active,
  grouped,
  draggedRef,
}: Pick<DesignElement, "id" | "type" | "name" | "hidden" | "locked"> & {
  text: string;
  active: boolean;
  grouped: boolean;
  /** The layer being dragged, shared by all rows. */
  draggedRef: { current: string | null };
}) {
  const store = useEditorStore();
  const [renaming, setRenaming] = useState(false);
  const [over, setOver] = useState(false);
  const Icon = ICONS[type];
  return (
    <li
      data-testid="layer"
      draggable={!renaming}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", name);
        draggedRef.current = id;
      }}
      onDragEnd={() => {
        draggedRef.current = null;
      }}
      onDragOver={(event) => {
        if (!draggedRef.current) return;
        event.preventDefault();
        setOver(draggedRef.current !== id);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        setOver(false);
        if (!draggedRef.current) return;
        event.preventDefault();
        // The dragged layer takes the place of the one it is dropped on.
        const page = pageOf(store.getState());
        const index = page.elements.findIndex((el) => el.id === id);
        store.getState().run({ type: "move-element", pageId: page.id, id: draggedRef.current, index });
      }}
      className={`group flex items-center rounded-md ${grouped ? "ml-4" : ""} ${active ? "bg-accent-soft" : "hover:bg-raised"} ${over ? "outline-2 outline-accent" : ""}`}
    >
      {renaming ? (
        <Input
          autoFocus
          aria-label="Layer name"
          className="m-1 h-7"
          maxLength={200}
          defaultValue={name}
          onFocus={(event) => event.target.select()}
          onBlur={(event) => {
            setRenaming(false);
            const next = event.target.value.trim();
            if (next) store.getState().patchElement(id, { name: next });
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") setRenaming(false);
          }}
        />
      ) : (
        <>
          <button
            aria-pressed={active}
            className={`flex min-w-0 flex-1 items-center gap-2 rounded-md py-1.5 pl-2 text-left ${hidden ? "text-muted" : ""}`}
            onDoubleClick={() => setRenaming(true)}
            onClick={(event) => {
              const { selection, select } = store.getState();
              const add = event.shiftKey || event.ctrlKey || event.metaKey;
              const toggled = active ? selection.filter((s) => s !== id) : [...selection, id];
              select(add ? toggled : [id]);
            }}
          >
            <Icon className="size-4 shrink-0" />
            <span className="truncate">{text ? `${name}: ${text}` : name}</span>
          </button>
          <IconButton label={`Rename ${name}`} className="size-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100" onClick={() => setRenaming(true)}>
            <Pencil />
          </IconButton>
          <IconButton label={`${hidden ? "Show" : "Hide"} ${name}`} className="size-7" onClick={() => store.getState().patchElement(id, { hidden: !hidden })}>
            {hidden ? <EyeOff /> : <Eye />}
          </IconButton>
          <IconButton label={`${locked ? "Unlock" : "Lock"} ${name}`} className="size-7" onClick={() => store.getState().patchElement(id, { locked: !locked })}>
            {locked ? <Lock /> : <LockOpen />}
          </IconButton>
        </>
      )}
    </li>
  );
});

/** Stands for a whole group; its members are listed below it. */
function GroupRow({ members, selection }: { members: DesignElement[]; selection: string[] }) {
  const store = useEditorStore();
  const ids = members.map((el) => el.id);
  const active = ids.every((id) => selection.includes(id));
  return (
    <li data-testid="layer-group" className={`rounded-md ${active ? "bg-accent-soft" : "hover:bg-raised"}`}>
      <button
        aria-pressed={active}
        className="flex w-full items-center gap-2 rounded-md py-1.5 pl-2 text-left"
        onClick={(event) => {
          const others = selection.filter((id) => !ids.includes(id));
          const add = event.shiftKey || event.ctrlKey || event.metaKey;
          store.getState().select(add ? (active ? others : [...others, ...ids]) : ids);
        }}
      >
        <Group className="size-4 shrink-0" />
        Group of {members.length}
      </button>
    </li>
  );
}

export function Layers() {
  const elements = useEditor((s) => pageOf(s).elements);
  const selection = useEditor((s) => s.selection);
  const draggedRef = useRef<string | null>(null);
  return (
    <section aria-labelledby="layers-heading" className="flex flex-[1_0_13rem] flex-col border-t border-line">
      <h2 id="layers-heading" className="px-4 pt-3 pb-1.5 font-medium">Layers</h2>
      {elements.length === 0 && <p className="px-4 text-muted">Elements you add appear here, topmost first.</p>}
      <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {unitsOf([...elements].reverse()).flatMap((unit) => [
          unit.length > 1 && <GroupRow key={unit[0]!.groupId} members={unit} selection={selection} />,
          ...unit.map((el) => (
            <LayerRow
              key={el.id}
              grouped={unit.length > 1}
              id={el.id}
              type={el.type}
              name={el.name}
              text={el.type === "text" ? el.text.trim().slice(0, 80) : ""}
              hidden={el.hidden}
              locked={el.locked}
              active={selection.includes(el.id)}
              draggedRef={draggedRef}
            />
          )),
        ])}
      </ul>
    </section>
  );
}
