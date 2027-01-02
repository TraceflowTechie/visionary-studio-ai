import type { DesignElement } from "./schema";

/** Elements as they are stacked: each group counts as one unit, and so does each element outside a group. */
export function unitsOf(elements: readonly DesignElement[]): DesignElement[][] {
  const units: DesignElement[][] = [];
  const groups = new Map<string, DesignElement[]>();
  for (const el of elements) {
    const group = el.groupId ? groups.get(el.groupId) : undefined;
    if (group) group.push(el);
    else {
      const unit = [el];
      units.push(unit);
      if (el.groupId) groups.set(el.groupId, unit);
    }
  }
  return units;
}

/** Keeps the rules for groups: members stay together, at the level of the topmost, and no group has one member. */
export function tidyGroups(elements: DesignElement[]): DesignElement[] {
  if (!elements.some((el) => el.groupId)) return elements;
  // Reading from the top down is what places a scattered group at its topmost member.
  return unitsOf(elements.toReversed())
    .map((unit) => (unit.length === 1 && unit[0]!.groupId ? [{ ...unit[0]!, groupId: null }] : unit))
    .flat()
    .reverse();
}

/** The selected elements as units: a fully selected group is one, and anything else is on its own. */
export function selectedUnits(elements: readonly DesignElement[], selection: readonly string[]): DesignElement[][] {
  return unitsOf(elements).flatMap((unit) => {
    const picked = unit.filter((el) => selection.includes(el.id));
    return picked.length === unit.length ? [unit] : picked.map((el) => [el]);
  });
}

/**
 * What a click on an element refers to: its whole group, or just the element once
 * part of that group is selected, which is how someone works inside a group.
 */
export function clickTarget(elements: readonly DesignElement[], selection: readonly string[], id: string): string[] {
  const groupId = elements.find((el) => el.id === id)?.groupId;
  if (!groupId) return [id];
  const members = elements.filter((el) => el.groupId === groupId).map((el) => el.id);
  const selected = members.filter((member) => selection.includes(member)).length;
  return selected > 0 && selected < members.length ? [id] : members;
}
