"use client";

import { Columns3 } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { IconHintButton } from "@/components/ui/IconActionButton";
import {
  getDefaultVisibleColumnIds,
  parseStoredColumnIds,
  toggleColumnId,
  type ColumnDefinition,
} from "@/lib/table-columns";

const COLUMNS_EVENT = "precificahub:columns-change";

function subscribeToColumnsStorage(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const onStorage = () => callback();
  window.addEventListener("storage", onStorage);
  window.addEventListener(COLUMNS_EVENT, onStorage);

  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(COLUMNS_EVENT, onStorage);
  };
}

function getServerColumnSnapshot(): string | null {
  return null;
}

export function useColumnVisibility<K extends string>(
  storageKey: string,
  columns: readonly ColumnDefinition<K>[]
) {
  const getSnapshot = useCallback(() => {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(storageKey);
    } catch {
      return null;
    }
  }, [storageKey]);

  const rawStored = useSyncExternalStore(
    subscribeToColumnsStorage,
    getSnapshot,
    getServerColumnSnapshot
  );

  const visibleIds = useMemo(
    () => parseStoredColumnIds(columns, rawStored),
    [columns, rawStored]
  );

  const visibleSet = useMemo(() => new Set<K>(visibleIds), [visibleIds]);

  const persistIds = useCallback(
    (nextIds: K[]) => {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(nextIds));
        window.dispatchEvent(new Event(COLUMNS_EVENT));
      } catch {
        // Ignora falha de escrita em modo privado/restrito
      }
    },
    [storageKey]
  );

  const isVisible = useCallback(
    (id: K) => visibleSet.has(id),
    [visibleSet]
  );

  const toggleColumn = useCallback(
    (id: K) => {
      const next = toggleColumnId(columns, visibleIds, id);
      persistIds(next);
    },
    [columns, visibleIds, persistIds]
  );

  const showAll = useCallback(() => {
    persistIds(columns.map((c) => c.id));
  }, [columns, persistIds]);

  const resetDefaults = useCallback(() => {
    persistIds(getDefaultVisibleColumnIds(columns));
  }, [columns, persistIds]);

  return {
    visibleIds,
    visibleSet,
    isVisible,
    toggleColumn,
    showAll,
    resetDefaults,
  };
}

interface ColumnVisibilityMenuProps<K extends string> {
  columns: readonly ColumnDefinition<K>[];
  visibleSet: Set<K>;
  onToggle: (id: K) => void;
  onShowAll: () => void;
  onResetDefaults: () => void;
  hint?: string;
  align?: "left" | "right";
}

export function ColumnVisibilityMenu<K extends string>({
  columns,
  visibleSet,
  onToggle,
  onShowAll,
  onResetDefaults,
  hint = "Escolher colunas da tabela",
  align = "right",
}: ColumnVisibilityMenuProps<K>) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const visibleInScopeCount = useMemo(
    () => columns.filter((col) => visibleSet.has(col.id)).length,
    [columns, visibleSet]
  );

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    const onMouseDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-block">
      <IconHintButton
        onClick={() => setOpen((prev) => !prev)}
        hint={`${hint} (${visibleInScopeCount}/${columns.length})`}
        icon={<Columns3 className="h-4 w-4" aria-hidden="true" />}
        badge={
          visibleInScopeCount !== columns.length
            ? `${visibleInScopeCount}/${columns.length}`
            : null
        }
        variant="secondary"
        hintAlign={align}
      />

      {open ? (
        <div
          role="dialog"
          aria-label="Selecionar colunas visíveis"
          className={`absolute top-full z-40 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl ${
            align === "left" ? "left-0" : "right-0"
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="text-xs font-semibold text-slate-800">
              Colunas ({visibleInScopeCount}/{columns.length})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onShowAll}
                className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-indigo-600 transition hover:bg-indigo-50"
              >
                Todas
              </button>
              <button
                type="button"
                onClick={onResetDefaults}
                className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100"
              >
                Padrão
              </button>
            </div>
          </div>

          <div className="mt-2 max-h-72 space-y-1 overflow-y-auto pr-1">
            {columns.map((col) => {
              const checked = visibleSet.has(col.id);
              const isLastVisible = checked && visibleInScopeCount <= 1;

              return (
                <label
                  key={col.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition ${
                    isLastVisible
                      ? "cursor-not-allowed text-slate-400"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isLastVisible}
                    onChange={() => onToggle(col.id)}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600 disabled:opacity-60"
                  />
                  <span className="truncate font-medium">{col.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
