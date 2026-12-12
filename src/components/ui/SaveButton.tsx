"use client";

import { Save } from "lucide-react";
import {
  IconHintButton,
  type HintAlign,
  type HintPosition,
} from "./IconActionButton";

interface SaveButtonProps {
  type?: "button" | "submit";
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  label?: string;
  loadingLabel?: string;
  className?: string;
  hintPosition?: HintPosition;
  hintAlign?: HintAlign;
}

export function SaveButton({
  type = "submit",
  onClick,
  disabled = false,
  loading = false,
  label = "Salvar",
  loadingLabel = "Salvando...",
  className = "",
  hintPosition = "top",
  hintAlign = "right",
}: SaveButtonProps) {
  const accessibleLabel = loading ? loadingLabel : label;

  return (
    <IconHintButton
      type={type}
      onClick={onClick}
      disabled={disabled}
      loading={loading}
      hint={accessibleLabel}
      icon={<Save className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />}
      variant="primary"
      size="md"
      hintPosition={hintPosition}
      hintAlign={hintAlign}
      className={className}
    />
  );
}
