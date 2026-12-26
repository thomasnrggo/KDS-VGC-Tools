"use client";

import { useState } from "react";
import type { ParsedPokemon } from "@/types";
import { IconName } from "@/enums";
import { useMessages, usePokemonText } from "@/hooks/useLanguage";
import { IconButton } from "../Button";
import { Icon } from "../Icon";
import { PokemonSprite } from "../PokemonSprite";
import { ItemIcon } from "../ItemIcon";
import { PokemonHoverCard } from "../PokemonHoverCard";
import { cn } from "@/lib/utils";

interface TeamRosterProps {
  pokemon: ParsedPokemon[];
  /** When set, non-matching Pokémon dim and matching ones get a highlight ring — used by the Opponents search. */
  isMatch?: (mon: ParsedPokemon) => boolean;
  /** "range" for an opponent's roster — see PokemonHoverCard's speedMode. */
  speedMode?: "exact" | "range";
  /** The Pokémon Champions icons instead of the artwork; a compact roster's tiles are small enough to always use them. */
  icons?: boolean;
  /** Smaller tiles, ten to a row — a box's up to 30 Pokémon in at most three rows. */
  compact?: boolean;
  /** When set, the Pokémon can be reordered: drag a tile onto another, or the arrows in its card (touch, keyboard). */
  onMove?: (from: number, to: number) => void;
}

/** Keys that follow a Pokémon when it moves, so its open card stays open: species, plus a count for repeats. */
function rosterKeys(pokemon: ParsedPokemon[]): string[] {
  const seen = new Map<string, number>();
  return pokemon.map(({ species }) => {
    const count = seen.get(species) ?? 0;
    seen.set(species, count + 1);
    return `${species}-${count}`;
  });
}

export function TeamRoster({
  pokemon,
  isMatch,
  speedMode,
  compact = false,
  icons = compact,
  onMove,
}: TeamRosterProps) {
  const t = useMessages();
  const text = usePokemonText();
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const keys = rosterKeys(pokemon);
  const canMove = !!onMove && pokemon.length > 1;

  function endDrag() {
    setDraggedIndex(null);
    setDropIndex(null);
  }

  function moveButtons(index: number, species: string) {
    const name = text.species(species);
    return (
      <>
        <IconButton
          onClick={() => onMove?.(index, index - 1)}
          disabled={index === 0}
          aria-label={t.teamBuilder.moveLeft(name)}
          title={t.teamBuilder.moveLeft(name)}
        >
          <Icon name={IconName.ChevronLeft} size={18} />
        </IconButton>
        <IconButton
          onClick={() => onMove?.(index, index + 1)}
          disabled={index === pokemon.length - 1}
          aria-label={t.teamBuilder.moveRight(name)}
          title={t.teamBuilder.moveRight(name)}
        >
          <Icon name={IconName.ChevronRight} size={18} />
        </IconButton>
      </>
    );
  }

  return (
    <div
      className={cn(
        compact
          ? "grid grid-cols-10 gap-1.5"
          : "grid grid-cols-6 gap-2 md:grid-cols-3 lg:grid-cols-6",
      )}
    >
      {pokemon.map((mon, index) => {
        const matched = isMatch?.(mon) ?? false;
        return (
          <div
            key={keys[index]}
            title={canMove ? t.opponents.dragToReorder : undefined}
            draggable={canMove || undefined}
            // Only this roster's own drags are handled (and stopped) here: a
            // whole row being dragged passes over on its way to the list.
            onDragStart={(event) => {
              if (!canMove) return;
              event.stopPropagation();
              event.dataTransfer.effectAllowed = "move";
              setDraggedIndex(index);
            }}
            onDragEnd={endDrag}
            onDragOver={(event) => {
              if (draggedIndex === null) return;
              event.preventDefault();
              event.stopPropagation();
              event.dataTransfer.dropEffect = "move";
              if (dropIndex !== index) setDropIndex(index);
            }}
            onDrop={(event) => {
              if (draggedIndex === null) return;
              event.preventDefault();
              event.stopPropagation();
              if (draggedIndex !== index) onMove?.(draggedIndex, index);
              endDrag();
            }}
            className={cn(
              "relative rounded-lg",
              draggedIndex === index && "opacity-40",
              dropIndex === index &&
                draggedIndex !== index &&
                "outline outline-2 outline-offset-2 outline-zinc-500",
              compact
                ? "aspect-square w-full md:aspect-auto md:h-11 md:w-11"
                : "aspect-square w-full md:aspect-auto md:h-16 md:w-16",
            )}
          >
            <PokemonHoverCard
              pokemon={mon}
              triggerClassName="h-full w-full cursor-pointer"
              trigger="click"
              speedMode={speedMode}
              actions={canMove ? moveButtons(index, mon.species) : undefined}
            >
              {(displayPokemon) => (
                <div
                  className={cn(
                    "relative h-full w-full overflow-hidden rounded-lg bg-zinc-500/20",
                    matched && "ring-2 ring-amber-400",
                  )}
                >
                  <PokemonSprite
                    species={displayPokemon.species}
                    item={displayPokemon.item}
                    fill
                    icon={icons}
                  />
                </div>
              )}
            </PokemonHoverCard>
            {mon.item && (
              <span className="absolute -right-1 -bottom-1">
                <ItemIcon item={mon.item} size={compact ? 16 : 24} />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
