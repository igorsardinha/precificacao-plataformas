"use client";

import { Loader2, Save } from "lucide-react";

interface SaveButtonProps {
  type?: "button" | "submit";
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  label?: string;
  loadingLabel?: string;
  className?: string;
}

export function SaveButton({
  type = "submit",
  onClick,
  disabled = false,
  loading = false,
  label = "Salvar",
  loadingLabel = "Salvando...",
  className = "",
}: SaveButtonProps) {
  const accessibleLabel = loading ? loadingLabel : label;

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      aria-label={accessibleLabel}
      title={accessibleLabel}
      aria-busy={loading || undefined}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 ${className}`.trim()}
    >
      {loading ? (
        <Loader2
          className="h-[1.125rem] w-[1.125rem] animate-spin"
          aria-hidden="true"
        />
      ) : (
        <Save className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
      )}
    </button>
  );
}
