"use client";

import { useRef, useState } from "react";
import { useMessages } from "@/hooks/useLanguage";

interface OpponentNameProps {
  label: string;
  onRename: (label: string) => void;
}

/** An opponent's name, renamed in place: click it, type; Enter or leaving saves, Escape (or an empty name) keeps the old one. */
export function OpponentName({ label, onRename }: OpponentNameProps) {
  const t = useMessages();
  const [isEditing, setIsEditing] = useState(false);
  const isCancelled = useRef(false);

  function finish(value: string) {
    setIsEditing(false);
    const next = value.trim();
    if (!isCancelled.current && next && next !== label) onRename(next);
  }

  if (!isEditing) {
    return (
      <button
        type="button"
        onClick={() => {
          isCancelled.current = false;
          setIsEditing(true);
        }}
        title={`${label} — ${t.opponentCard.renameHint}`}
        className="min-w-0 cursor-text truncate text-left text-xs font-semibold tracking-wide text-zinc-600 uppercase hover:text-zinc-900 hover:underline hover:decoration-dotted hover:underline-offset-4"
      >
        {label}
      </button>
    );
  }

  return (
    <input
      type="text"
      autoFocus
      defaultValue={label}
      aria-label={t.opponentCard.renameLabel}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={(event) => finish(event.currentTarget.value)}
      onKeyDown={(event) => {
        // Enter also confirms an IME suggestion — that isn't done typing yet.
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Escape") isCancelled.current = true;
        if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
      }}
      // As typed, not in capitals; 16px on phones, or iOS zooms in on focus.
      className="h-7 min-w-0 flex-1 rounded-md border border-zinc-300 bg-field px-1.5 text-base font-semibold text-zinc-900 focus:ring-2 focus:ring-zinc-400 focus:outline-none md:text-xs"
    />
  );
}
