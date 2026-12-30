import { applyCommand, type Command } from "./commands";
import type { DesignDocument } from "./schema";

const LIMIT = 200;

/** Snapshots share unchanged parts, so keeping many of them is cheap. */
export interface History {
  past: DesignDocument[];
  present: DesignDocument;
  future: DesignDocument[];
  /** While set, commands with the same group extend the latest undo step instead of adding one. */
  group: string | null;
}

export const createHistory = (present: DesignDocument): History => ({
  past: [],
  present,
  future: [],
  group: null,
});

export function execute(history: History, command: Command, group: string | null = null): History {
  const present = applyCommand(history.present, command);
  if (present === history.present) return history;
  if (group !== null && group === history.group) return { ...history, present };
  return { past: [...history.past, history.present].slice(-LIMIT), present, future: [], group };
}

/** Applies a follow-up correction, such as a text height once its font has loaded, without an undo step. */
export const amend = (history: History, command: Command): History => ({
  ...history,
  present: applyCommand(history.present, command),
});

export const endGroup = (history: History): History =>
  history.group === null ? history : { ...history, group: null };

export function undo(history: History): History {
  const previous = history.past.at(-1);
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    group: null,
  };
}

export function redo(history: History): History {
  const next = history.future[0];
  if (!next) return history;
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
    group: null,
  };
}
