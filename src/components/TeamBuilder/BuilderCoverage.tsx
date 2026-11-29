"use client";

import { TypeIcon } from "../TypeIcon";
import { useMessages, usePokemonText } from "@/hooks/useLanguage";
import { analyzeTeamCoverage, coverageGaps, weakSpots } from "@/lib/teamCoverage";
import type { ParsedPokemon } from "@/types";

/** The Pokémon a team needs before its typing says anything. */
export const MIN_COVERAGE_POKEMON = 2;
/** A type is shown as a weakness from this many members weak to it — one alone isn't worth the room. */
export const MIN_WEAK_MEMBERS = 2;

/**
 * The Team Builder's live typing, beside the team's tiles: the types the team
 * is weak to (more of it weak than resisting, or 3+ weak — the Coverage tab's
 * "Watch out", see weakSpots) that 2+ members are weak to, with how many, and the types nothing
 * on it hits super effectively (coverageGaps). Updates as the team is built;
 * nothing until it has MIN_COVERAGE_POKEMON. Each type's tooltip has the count.
 */
export function BuilderCoverage({ pokemon }: { pokemon: ParsedPokemon[] }) {
  const t = useMessages();
  const text = usePokemonText();
  if (pokemon.length < MIN_COVERAGE_POKEMON) return null;
  const coverage = analyzeTeamCoverage(pokemon);
  const weak = weakSpots(coverage).filter((row) => row.weak >= MIN_WEAK_MEMBERS);
  const gaps = coverageGaps(coverage);

  return (
    <div
      aria-label={t.teamBuilder.coverageLabel}
      className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600"
    >
      {weak.length === 0 && gaps.length === 0 ? (
        <span className="text-green-700">{t.teamBuilder.coverageFine}</span>
      ) : (
        <>
          {weak.length > 0 && (
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-red-700">{t.teamBuilder.weakTo}</span>
              {weak.map((row) => (
                <span
                  key={row.type}
                  title={t.teamBuilder.weakToType(text.type(row.type), row.weak, row.resist)}
                  className="flex items-center gap-0.5 rounded-full bg-red-50 py-0.5 pr-1.5 pl-0.5 dark:bg-red-950/40"
                >
                  <TypeIcon type={row.type} size={16} />
                  <span className="font-semibold text-red-700 tabular-nums">×{row.weak}</span>
                </span>
              ))}
            </span>
          )}
          {gaps.length > 0 && (
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-amber-700">{t.teamBuilder.noSuperEffective}</span>
              {gaps.map((row) => (
                <span key={row.type} title={text.type(row.type)}>
                  <TypeIcon type={row.type} size={16} />
                </span>
              ))}
            </span>
          )}
        </>
      )}
    </div>
  );
}
