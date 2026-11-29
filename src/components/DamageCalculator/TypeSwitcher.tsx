"use client";

import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { TextAction } from "../Button";
import { TypeIcon } from "../TypeIcon";
import { useMessages, usePokemonText } from "@/hooks/useLanguage";
import { COVERAGE_TYPES } from "@/lib/teamCoverage";
import { cn } from "@/lib/utils";

interface TypeSwitcherProps {
  /** The Pokémon's own types (its form's, a Mega's included). */
  ownTypes: string[];
  /** Its types in battle when a move changed them (Soak, Forest's Curse…), else undefined. */
  override: string[] | undefined;
  /** The new types — undefined goes back to its own. */
  onChange: (types: string[] | undefined) => void;
  /** For labels: the Pokémon's name. */
  name: string;
  /** Merged onto the button — e.g. to take its row's height. */
  className?: string;
}

/**
 * The calculator's "Type": a Pokémon's types in battle, for the moves that
 * change them (Soak makes it Water, Forest's Curse adds Grass, Burn Up drops
 * Fire…). Shows the current types — marked when changed — and opens every
 * type to pick one or two; picking a third replaces the second. The calc
 * uses them for STAB and type effectiveness, and its line says so
 * ("Water-type Sylveon").
 */
export function TypeSwitcher({ ownTypes, override, onChange, name, className }: TypeSwitcherProps) {
  const t = useMessages();
  const text = usePokemonText();
  const [open, setOpen] = useState(false);
  const current = override ?? ownTypes;
  const changed = !!override;

  function toggle(type: string) {
    const next = current.includes(type)
      ? current.filter((picked) => picked !== type)
      : current.length >= 2
        ? [current[0], type]
        : [...current, type];
    if (next.length === 0) return;
    const same = next.length === ownTypes.length && next.every((type) => ownTypes.includes(type));
    onChange(same ? undefined : next);
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={t.calcPanel.typeLabel(name, current.map(text.type).join("/"))}
        title={changed ? t.calcPanel.typeChanged : t.calcPanel.typeHint}
        className={cn(
          "flex shrink-0 items-center gap-1 rounded-lg border bg-zinc-50 px-2 transition-colors hover:bg-zinc-100",
          changed ? "border-amber-500 ring-1 ring-amber-400" : "border-zinc-300",
          className,
        )}
      >
        {current.map((type) => (
          <TypeIcon key={type} type={type} size={20} />
        ))}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
          <Popover.Popup className="flex w-64 flex-col gap-2 rounded-lg border border-zinc-200 bg-raised p-3 text-xs text-zinc-700 shadow-lg outline-none">
            <p className="text-zinc-600">{t.calcPanel.typePickHint}</p>
            <div className="grid grid-cols-6 gap-1.5">
              {COVERAGE_TYPES.map((type) => {
                const picked = current.includes(type);
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => toggle(type)}
                    aria-pressed={picked}
                    aria-label={text.type(type)}
                    title={text.type(type)}
                    className={cn(
                      "flex items-center justify-center rounded-md p-1 transition-opacity",
                      picked ? "bg-zinc-200 ring-2 ring-zinc-600" : "opacity-50 hover:opacity-100",
                    )}
                  >
                    <TypeIcon type={type} size={22} />
                  </button>
                );
              })}
            </div>
            {changed && (
              <TextAction
                className="self-start text-xs"
                onClick={() => {
                  onChange(undefined);
                  setOpen(false);
                }}
              >
                {t.calcPanel.typeReset(ownTypes.map(text.type).join("/"))}
              </TextAction>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
