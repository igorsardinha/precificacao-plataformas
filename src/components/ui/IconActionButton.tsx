"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

export type IconActionVariant =
  | "primary"
  | "secondary"
  | "indigo"
  | "emerald"
  | "amber"
  | "danger"
  | "ghost";

export type IconActionSize = "sm" | "md";
export type HintPosition = "top" | "bottom";
export type HintAlign = "center" | "left" | "right";

interface BaseIconHintProps {
  hint: string;
  icon: ReactNode;
  badge?: string | number | null;
  variant?: IconActionVariant;
  size?: IconActionSize;
  hintPosition?: HintPosition;
  hintAlign?: HintAlign;
  className?: string;
}

export interface IconHintButtonProps extends BaseIconHintProps {
  type?: "button" | "submit" | "reset";
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
}

export interface IconHintLinkProps extends BaseIconHintProps {
  href: string;
  download?: string;
}

const VARIANT_CLASSES: Record<IconActionVariant, string> = {
  primary:
    "bg-indigo-600 text-white shadow-xs hover:bg-indigo-700 border border-transparent",
  secondary:
    "border border-slate-300 bg-white text-slate-700 shadow-xs hover:bg-slate-50",
  indigo:
    "border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100",
  emerald:
    "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
  amber:
    "bg-amber-500 text-white shadow-xs hover:bg-amber-600 border border-transparent",
  danger:
    "border border-rose-200 bg-white text-rose-600 hover:bg-rose-50",
  ghost:
    "border border-transparent bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900",
};

const SIZE_CLASSES: Record<IconActionSize, string> = {
  sm: "h-9 w-9 rounded-lg",
  md: "h-10 w-10 rounded-xl",
};

interface TooltipCoords {
  top: number;
  left: number;
}

function useFloatingHint(
  hintPosition: HintPosition,
  hintAlign: HintAlign,
  disabled?: boolean
) {
  const [coords, setCoords] = useState<TooltipCoords | null>(null);

  function showHint(target: HTMLElement) {
    if (disabled) return;
    const rect = target.getBoundingClientRect();
    const top =
      hintPosition === "bottom" ? rect.bottom + 8 : rect.top - 8;
    const left =
      hintAlign === "left"
        ? rect.left
        : hintAlign === "right"
          ? rect.right
          : rect.left + rect.width / 2;
    setCoords({ top, left });
  }

  function hideHint() {
    setCoords(null);
  }

  const transformClass = [
    hintPosition === "top" ? "-translate-y-full" : "",
    hintAlign === "center"
      ? "-translate-x-1/2"
      : hintAlign === "right"
        ? "-translate-x-full"
        : "",
  ]
    .filter(Boolean)
    .join(" ");

  return { coords, showHint, hideHint, transformClass };
}

function FloatingTooltip({
  hint,
  coords,
  transformClass,
}: {
  hint: string;
  coords: TooltipCoords | null;
  transformClass: string;
}) {
  if (!coords) return null;

  return (
    <span
      role="tooltip"
      style={{ top: coords.top, left: coords.left }}
      className={`pointer-events-none fixed z-[9999] whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white shadow-lg ${transformClass}`.trim()}
    >
      {hint}
    </span>
  );
}

function CornerBadge({ badge }: { badge?: string | number | null }) {
  if (badge === undefined || badge === null || badge === "") return null;

  return (
    <span className="pointer-events-none absolute -top-1.5 -right-1.5 min-w-[1.125rem] rounded-full border border-white bg-indigo-600 px-1 py-0.2 text-center text-[10px] font-bold leading-tight text-white shadow-xs">
      {badge}
    </span>
  );
}

export function IconHintButton({
  type = "button",
  onClick,
  disabled = false,
  loading = false,
  hint,
  icon,
  badge,
  variant = "secondary",
  size = "md",
  hintPosition = "top",
  hintAlign = "center",
  className = "",
}: IconHintButtonProps) {
  const isDisabled = disabled || loading;
  const { coords, showHint, hideHint, transformClass } = useFloatingHint(
    hintPosition,
    hintAlign,
    isDisabled
  );

  const sharedClasses =
    `relative inline-flex shrink-0 items-center justify-center transition disabled:cursor-not-allowed disabled:opacity-55 ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`.trim();

  return (
    <>
      <button
        type={type}
        onClick={(event) => {
          hideHint();
          if (!isDisabled && onClick) {
            onClick();
          }
          void event;
        }}
        disabled={isDisabled}
        aria-label={hint}
        title={hint}
        aria-busy={loading || undefined}
        onMouseEnter={(e) => showHint(e.currentTarget)}
        onMouseLeave={hideHint}
        onFocus={(e) => showHint(e.currentTarget)}
        onBlur={hideHint}
        className={sharedClasses}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          icon
        )}
        <CornerBadge badge={badge} />
      </button>
      <FloatingTooltip
        hint={hint}
        coords={coords}
        transformClass={transformClass}
      />
    </>
  );
}

export function IconHintLink({
  href,
  download,
  hint,
  icon,
  badge,
  variant = "secondary",
  size = "md",
  hintPosition = "top",
  hintAlign = "center",
  className = "",
}: IconHintLinkProps) {
  const { coords, showHint, hideHint, transformClass } = useFloatingHint(
    hintPosition,
    hintAlign,
    false
  );

  const sharedClasses =
    `relative inline-flex shrink-0 items-center justify-center transition ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`.trim();

  if (download !== undefined) {
    return (
      <>
        <a
          href={href}
          download={download}
          aria-label={hint}
          title={hint}
          onClick={hideHint}
          onMouseEnter={(e) => showHint(e.currentTarget)}
          onMouseLeave={hideHint}
          onFocus={(e) => showHint(e.currentTarget)}
          onBlur={hideHint}
          className={sharedClasses}
        >
          {icon}
          <CornerBadge badge={badge} />
        </a>
        <FloatingTooltip
          hint={hint}
          coords={coords}
          transformClass={transformClass}
        />
      </>
    );
  }

  return (
    <>
      <Link
        href={href}
        aria-label={hint}
        title={hint}
        onClick={hideHint}
        onMouseEnter={(e) => showHint(e.currentTarget)}
        onMouseLeave={hideHint}
        onFocus={(e) => showHint(e.currentTarget)}
        onBlur={hideHint}
        className={sharedClasses}
      >
        {icon}
        <CornerBadge badge={badge} />
      </Link>
      <FloatingTooltip
        hint={hint}
        coords={coords}
        transformClass={transformClass}
      />
    </>
  );
}
