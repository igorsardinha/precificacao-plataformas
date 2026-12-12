export interface ColumnDefinition<K extends string = string> {
  id: K;
  label: string;
  defaultVisible?: boolean;
}

export function getDefaultVisibleColumnIds<K extends string>(
  columns: readonly ColumnDefinition<K>[]
): K[] {
  const defaults = columns
    .filter((col) => col.defaultVisible !== false)
    .map((col) => col.id);

  if (defaults.length > 0) {
    return defaults;
  }

  return columns.length > 0 ? [columns[0].id] : [];
}

export function parseStoredColumnIds<K extends string>(
  columns: readonly ColumnDefinition<K>[],
  raw: string | null
): K[] {
  const defaults = getDefaultVisibleColumnIds(columns);
  if (!raw) return defaults;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaults;

    const validSet = new Set<K>(columns.map((c) => c.id));
    const selectedSet = new Set<K>();

    for (const entry of parsed) {
      if (typeof entry === "string" && validSet.has(entry as K)) {
        selectedSet.add(entry as K);
      }
    }

    if (selectedSet.size === 0) return defaults;

    return columns
      .map((col) => col.id)
      .filter((id) => selectedSet.has(id));
  } catch {
    return defaults;
  }
}

export function toggleColumnId<K extends string>(
  columns: readonly ColumnDefinition<K>[],
  current: readonly K[],
  targetId: K
): K[] {
  const currentSet = new Set(current);

  if (currentSet.has(targetId)) {
    if (currentSet.size <= 1) {
      return columns.map((c) => c.id).filter((id) => currentSet.has(id));
    }
    currentSet.delete(targetId);
  } else {
    currentSet.add(targetId);
  }

  return columns.map((c) => c.id).filter((id) => currentSet.has(id));
}
