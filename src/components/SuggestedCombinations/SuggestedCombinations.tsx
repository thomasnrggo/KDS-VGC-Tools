"use client";

import { Button } from "../Button";
import { Icon } from "../Icon";
import { PokemonSprite } from "../PokemonSprite";
import { IconName } from "@/enums";
import { generateId } from "@/lib/id";
import { useMessages, usePokemonText } from "@/hooks/useLanguage";
import { useMeta } from "@/hooks/useMeta";
import { useMetaSpreads } from "@/hooks/useMetaSpreads";
import {
  hasCombination,
  metaThreatSets,
  suggestCombinations,
  type SuggestedCombination,
} from "@/lib/threats";
import { megaFormSpecies } from "@/lib/species/megaForm";
import { speciesLabel } from "@/lib/species/speciesLabel";
import type { ParsedPokemon, TeamCombination } from "@/types";

/** The meta Pokémon the suggestions are scored against (most used first). */
const SUGGESTION_POKEMON = 20;
/** Unanswered sets named in a suggestion's reasons. */
const UNANSWERED_SHOWN = 3;

interface SuggestedCombinationsProps {
  pokemon: ParsedPokemon[];
  regulationId: string | undefined;
  /** The team's saved combinations — a suggestion already among them isn't offered. */
  saved: TeamCombination[];
  onAdd: (combination: TeamCombination) => void;
  /** Its flag is off — only staff see it: say so. */
  isPreview?: boolean;
}

/**
 * The Strategy tab's suggested lead/back combinations (a preview behind the
 * suggestedCombinations flag): the team's best fours against the
 * metagame's most-used sets, by rules (see suggestCombinations), each with
 * why and an Add that makes it one of the team's combinations.
 */
export function SuggestedCombinations({
  pokemon,
  regulationId,
  saved,
  onAdd,
  isPreview = false,
}: SuggestedCombinationsProps) {
  const t = useMessages();
  const text = usePokemonText();
  const { meta, isLoading } = useMeta(regulationId ?? "");
  const { spreads } = useMetaSpreads(regulationId ?? "");
  const copy = t.combination.suggested;
  if (!regulationId || pokemon.length < 4) return null;
  if (!meta) {
    return isLoading ? <p className="text-xs text-zinc-500">{copy.loading}</p> : null;
  }

  const seen = new Set<string>();
  const sets = metaThreatSets(meta.official.recent?.pokemon ?? meta.official.pokemon, { spreads })
    .filter((set) => {
      if (seen.has(set.species)) return false;
      seen.add(set.species);
      return true;
    })
    .slice(0, SUGGESTION_POKEMON);
  const suggestions = suggestCombinations(pokemon, sets).filter(
    (suggestion) => !hasCombination(saved, suggestion),
  );
  if (suggestions.length === 0) return null;

  const name = (index: number) =>
    pokemon[index].nickname || speciesLabel(text, pokemon[index].species);

  /** The reasons, as lines — shown on the card and kept in the combination's notes. */
  const reasons = (suggestion: SuggestedCombination) => {
    const lines = [copy.answers(suggestion.answered.length, sets.length, suggestion.kos)];
    if (suggestion.leadRoles.length > 0) {
      const roles = [...new Map(suggestion.leadRoles.map((r) => [r.role, r])).values()];
      lines.push(copy.turnOne(roles.map((r) => `${r.via} (${name(r.index)})`).join(", ")));
    }
    if (suggestion.mega !== null) lines.push(copy.mega(name(suggestion.mega)));
    if (suggestion.unanswered.length > 0) {
      lines.push(
        copy.noAnswer(
          suggestion.unanswered
            .slice(0, UNANSWERED_SHOWN)
            .map((set) => speciesLabel(text, set.species))
            .join(", "),
        ),
      );
    }
    return lines;
  };

  function add(suggestion: SuggestedCombination) {
    const isMega = (index: number) => suggestion.mega === index;
    onAdd({
      id: generateId(),
      name: copy.name(name(suggestion.lead[0]), name(suggestion.lead[1])),
      labels: [copy.label],
      leadPair: suggestion.lead,
      backPair: suggestion.back,
      leadMega: [isMega(suggestion.lead[0]), isMega(suggestion.lead[1])],
      backMega: [isMega(suggestion.back[0]), isMega(suggestion.back[1])],
      notes: reasons(suggestion).join("\n"),
    });
  }

  const sprite = (index: number, mega: boolean) => {
    const mon = pokemon[index];
    const species = (mega && megaFormSpecies(mon.species, mon.item)) || mon.species;
    return (
      <span
        key={index}
        title={name(index)}
        className="relative h-10 w-10 shrink-0 rounded-md bg-zinc-100"
      >
        <PokemonSprite species={species} fill icon />
      </span>
    );
  };

  return (
    <section aria-label={copy.title} className="flex flex-col gap-2">
      <h3 className="flex flex-wrap items-baseline gap-x-2 text-xs font-semibold tracking-wide text-zinc-500 uppercase">
        {copy.title}
        {isPreview && (
          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-normal text-amber-900 normal-case dark:bg-amber-950/60 dark:text-amber-200">
            {copy.preview}
          </span>
        )}
        <span className="font-normal tracking-normal normal-case">{copy.hint(sets.length)}</span>
      </h3>
      <ul className="flex flex-col gap-2">
        {suggestions.map((suggestion) => (
          <li
            key={[...suggestion.lead, ...suggestion.back].join("-")}
            className="flex flex-col gap-2 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-3"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="flex items-center gap-1.5">
                <span className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                  {t.combination.leads}
                </span>
                {suggestion.lead.map((index) => sprite(index, suggestion.mega === index))}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                  {t.combination.back}
                </span>
                {suggestion.back.map((index) => sprite(index, suggestion.mega === index))}
              </span>
              <Button
                variant="outline"
                onClick={() => add(suggestion)}
                className="ml-auto flex items-center gap-1 px-3 py-1 text-xs"
              >
                <Icon name={IconName.Add} size={14} />
                {copy.add}
              </Button>
            </div>
            <ul className="flex flex-col gap-0.5 text-xs text-zinc-600">
              {reasons(suggestion).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
