import type { ParsedPokemon } from "@/types";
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
  /** Smaller tiles, ten to a row — a box's up to 30 Pokémon in at most three rows. */
  compact?: boolean;
}

export function TeamRoster({ pokemon, isMatch, speedMode, compact = false }: TeamRosterProps) {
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
            key={`${mon.species}-${index}`}
            className={cn(
              "relative",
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
            >
              {(displayPokemon) => (
                <div
                  className={cn(
                    "relative h-full w-full overflow-hidden rounded-lg bg-zinc-500/20",
                    matched && "ring-2 ring-amber-400",
                  )}
                >
                  <PokemonSprite species={displayPokemon.species} item={displayPokemon.item} fill />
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
