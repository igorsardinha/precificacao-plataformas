"use client";

import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useCallback, useId, useState, useSyncExternalStore } from "react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { hasPermission } from "@/lib/permissions";
import {
  LATEST_RELEASE_ID,
  RELEASE_HISTORY,
  getWhatsNewStorageKey,
  shouldAutoOpenWhatsNew,
  type WhatsNewBadgeTone,
} from "@/lib/whats-new";

const WHATS_NEW_EVENT = "precificahub:whats-new-change";

function subscribeWhatsNew(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const onChange = () => callback();
  window.addEventListener("storage", onChange);
  window.addEventListener(WHATS_NEW_EVENT, onChange);

  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(WHATS_NEW_EVENT, onChange);
  };
}

function getServerWhatsNewSnapshot(): string | null {
  return "dismissed";
}

function useWhatsNewStoredState(userId: string) {
  const storageKey = getWhatsNewStorageKey(userId);

  const getSnapshot = useCallback(() => {
    if (typeof window === "undefined") return "dismissed";
    try {
      return window.localStorage.getItem(storageKey);
    } catch {
      return "dismissed";
    }
  }, [storageKey]);

  const stored = useSyncExternalStore(
    subscribeWhatsNew,
    getSnapshot,
    getServerWhatsNewSnapshot
  );

  const dismiss = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(storageKey, "dismissed");
      window.dispatchEvent(new Event(WHATS_NEW_EVENT));
    } catch {
      // Ignora erro em navegador restrito
    }
  }, [storageKey]);

  return {
    unread: shouldAutoOpenWhatsNew(stored),
    dismiss,
  };
}

export function useWhatsNewUnread(userId: string): boolean {
  return useWhatsNewStoredState(userId).unread;
}

const BADGE_CLASSES: Record<WhatsNewBadgeTone, string> = {
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
};

interface WhatsNewModalProps {
  userId: string;
  userPermissions: readonly string[];
  manualOpen: boolean;
  onManualClose: () => void;
}

export function WhatsNewModal({
  userId,
  userPermissions,
  manualOpen,
  onManualClose,
}: WhatsNewModalProps) {
  const titleId = useId();
  const [selectedReleaseId, setSelectedReleaseId] =
    useState<string>(LATEST_RELEASE_ID);
  const { unread, dismiss } = useWhatsNewStoredState(userId);
  const isOpen = manualOpen || unread;

  const selectedRelease =
    RELEASE_HISTORY.find((release) => release.id === selectedReleaseId) ??
    RELEASE_HISTORY[0];

  function handleClose() {
    dismiss();
    onManualClose();
  }

  return (
    <ModalDialog
      open={isOpen}
      onClose={handleClose}
      title={`Novidades do sistema — ${selectedRelease.dateLabel}`}
      titleId={titleId}
      description="Veja o que há de novo para facilitar sua rotina. Itens marcados como BETA continuam recebendo melhorias."
      closedBy="any"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs font-medium text-slate-700">
            {selectedRelease.headline}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <label
              htmlFor={`${titleId}-release`}
              className="text-[11px] font-medium text-slate-500"
            >
              Versão
            </label>
            <select
              id={`${titleId}-release`}
              value={selectedRelease.id}
              onChange={(event) => setSelectedReleaseId(event.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
            >
              {RELEASE_HISTORY.map((release) => (
                <option key={release.id} value={release.id}>
                  {release.id === LATEST_RELEASE_ID
                    ? `${release.dateLabel} — Mais recente`
                    : release.dateLabel}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {selectedRelease.items.map((item) => {
            const canOpenHref =
              Boolean(item.href) &&
              (!item.requiredPermission ||
                hasPermission(userPermissions, item.requiredPermission));

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${BADGE_CLASSES[item.badgeTone]}`}
                      >
                        {item.badge}
                      </span>
                      {item.isBeta ? (
                        <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900 ring-1 ring-amber-300">
                          BETA
                        </span>
                      ) : null}
                    </div>
                    <Sparkles
                      className="h-3.5 w-3.5 text-indigo-500"
                      aria-hidden="true"
                    />
                  </div>
                  <h2 className="mt-2 text-sm font-semibold text-slate-900">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>

                {canOpenHref && item.href ? (
                  <div className="mt-3 pt-2 border-t border-slate-200/70">
                    <Link
                      href={item.href}
                      onClick={handleClose}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700"
                    >
                      <span>Acessar recurso</span>
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            Você pode reabrir este resumo a qualquer momento pelo ícone{" "}
            <strong>Novidades</strong> no topo da tela.
          </p>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Entendi, começar a usar</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
