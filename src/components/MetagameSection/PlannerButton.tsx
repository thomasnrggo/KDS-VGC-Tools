"use client";

import Link from "next/link";
import { useFeatureFlags } from "@/hooks/useFeatureFlags";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { useMessages } from "@/hooks/useLanguage";
import { useOpponents } from "@/hooks/useOpponents";
import { IconName } from "@/enums";
import { formatTeamPaste } from "@/lib/formatPokemonPaste";
import { teamKey } from "@/lib/meta/teamResults";
import { addPasteToOpponents } from "@/lib/teamExport";
import { cn } from "@/lib/utils";
import type { ParsedPokemon } from "@/types";
import { Button, buttonVariants } from "../Button";
import { Icon } from "../Icon";
import { FOOTER_BUTTON } from "./MetaParts";

/**
 * Adds a team to My opponents in the Matchup Planner — or, when an opponent
 * there already has the same six Pokémon (any sets), says so and links to it,
 * like the team analysis does.
 */
export function PlannerButton({
  name,
  pokemon,
  regulationId,
}: {
  name: string;
  pokemon: ParsedPokemon[];
  regulationId: string;
}) {
  const t = useMessages();
  const { flags } = useFeatureFlags();
  const { isStaff } = useIsAdmin();
  const { opponents, isLoading, addOpponents } = useOpponents();
  if (!flags.matchupPlanner && !isStaff) return null;

  const keyOf = (team: ParsedPokemon[]) => teamKey(team.map((mon) => mon.species));
  const key = keyOf(pokemon);
  const existing = opponents.find(
    (opponent) => opponent.regulationId === regulationId && keyOf(opponent.team.pokemon) === key,
  );
  if (existing)
    return (
      <Link
        href="/matchup-planner"
        title={t.watchouts.inPlannerAs(existing.label)}
        className={cn(buttonVariants({ variant: "outline" }), FOOTER_BUTTON)}
      >
        <Icon name={IconName.Check} size={16} className="text-green-700 dark:text-green-400" />
        {t.watchouts.inPlanner}
      </Link>
    );
  return (
    <Button
      disabled={isLoading}
      title={t.teamPage.addToOpponentsHint}
      onClick={() =>
        addPasteToOpponents({
          name,
          paste: formatTeamPaste(pokemon),
          regulationId,
          opponents,
          addOpponents,
        })
      }
      className={FOOTER_BUTTON}
    >
      <Icon name={IconName.Add} size={16} className="max-sm:hidden" />
      {t.teamPage.addToOpponents}
    </Button>
  );
}
