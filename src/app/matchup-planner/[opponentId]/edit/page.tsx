"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useMyTeams } from "@/hooks/useMyTeams";
import { useAuth } from "@/hooks/useAuth";
import { useMessages } from "@/hooks/useLanguage";
import { useOpponents } from "@/hooks/useOpponents";
import { LoadingState } from "@/components/LoadingState";
import { MyTeamHeader } from "@/components/MyTeamHeader";
import { TeamBuilder } from "@/components/TeamBuilder";
import { REGULATIONS } from "@/data/regulations";
import { opponentWithNewTeam, opponentWithoutPokemon } from "@/lib/rosterSlots";
import type { Opponent, Team } from "@/types";

interface EditOpponentPageProps {
  params: Promise<{ opponentId: string }>;
}

/** The opponent's team as the builder edits it: under the opponent's own name, regulation and link. */
function builderTeam(opponent: Opponent): Team {
  return {
    ...opponent.team,
    name: opponent.label,
    regulationIds: [opponent.regulationId],
    pokepasteUrl: opponent.pokepasteUrl,
  };
}

/** The opponent with the builder's team; its name and link are the opponent's own. */
function withBuilderTeam(opponent: Opponent, { pokepasteUrl, ...team }: Team): Opponent {
  return { ...opponent, label: team.name, team, pokepasteUrl };
}

/**
 * One of your own opponents in the Team Builder, saved as you go like your
 * teams. Plans against it follow its Pokémon. Not for a prep group's: its
 * members' private plans point at the shared roster and can't be updated.
 */
export default function EditOpponentPage({ params }: EditOpponentPageProps) {
  const { opponentId } = use(params);
  const t = useMessages();
  const {
    activeTeams,
    activeTeamId,
    isLoading: isLoadingTeams,
    addTeam,
    editTeam,
    removeTeam,
    setActiveTeamId,
  } = useMyTeams();
  const { user, isLoading: isAuthLoading, signInWithGoogle, signOut } = useAuth();
  const { opponents, isLoading, updateOpponent, moveOpponentPokemon } = useOpponents();
  const opponent = opponents.find((saved) => saved.id === opponentId) ?? null;
  // The last name that wasn't blank: what clearing the field goes back to.
  const [lastName, setLastName] = useState("");
  if (opponent?.label.trim() && opponent.label !== lastName) setLastName(opponent.label);

  const plannerHref = opponent
    ? `/matchup-planner?regulation=${opponent.regulationId}`
    : "/matchup-planner";

  return (
    <div className="flex flex-1 flex-col">
      <MyTeamHeader
        teams={activeTeams}
        activeTeamId={activeTeamId}
        isLoading={isLoadingTeams}
        addTeam={addTeam}
        editTeam={editTeam}
        removeTeam={removeTeam}
        setActiveTeamId={setActiveTeamId}
        currentPage="matchup-planner"
        selectedRegulationId={opponent?.regulationId ?? REGULATIONS[0]?.id ?? ""}
        authUser={user}
        isAuthLoading={isAuthLoading}
        onSignIn={signInWithGoogle}
        onSignOut={signOut}
      />

      {isLoading ? (
        <LoadingState />
      ) : !opponent ? (
        <div className="flex flex-col items-center gap-3 p-14 text-center">
          <p className="text-lg font-semibold text-zinc-900">{t.matchupPage.opponentNotFound}</p>
          <p className="text-sm text-zinc-600">{t.matchupPage.removedElsewhere}</p>
          <Link href={plannerHref} className="text-sm font-medium text-zinc-600 hover:underline">
            {t.opponents.builder.backToPlanner}
          </Link>
        </div>
      ) : (
        <div className="flex w-full flex-col gap-4 px-3 py-4 sm:p-6">
          <TeamBuilder
            team={builderTeam(opponent)}
            heading={`${opponent.label} — ${t.teamBuilder.editPokemon}`}
            onChange={(updater) =>
              updateOpponent(opponentId, (current) =>
                withBuilderTeam(current, updater(builderTeam(current))),
              )
            }
            onRemovePokemon={(index) =>
              updateOpponent(opponentId, (current) => opponentWithoutPokemon(current, index))
            }
            onMovePokemon={(from, to) => moveOpponentPokemon(opponentId, from, to)}
            opponent={{
              backHref: plannerHref,
              defaultName: lastName,
              isSaved: true,
              onImport: (pokemon, rawPaste) =>
                updateOpponent(opponentId, (current) =>
                  opponentWithNewTeam(current, {
                    ...current.team,
                    pokemon,
                    rawPaste,
                  }),
                ),
            }}
          />
        </div>
      )}
    </div>
  );
}
