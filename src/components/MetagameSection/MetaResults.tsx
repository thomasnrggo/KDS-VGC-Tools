"use client";

/** How a team did: what it loses to and beats, and a run round by round. */

import { useMessages, usePokemonText } from "@/hooks/useLanguage";
import { cn } from "@/lib/utils";
import { speciesLabel } from "@/lib/species/speciesLabel";
import { shortTournamentName } from "@/lib/meta/metaDocument";
import { teamMatchups, type Matchup, type RunRound, type TeamResult } from "@/lib/meta/teamResults";
import { PokemonSprite } from "../PokemonSprite";
import { TeamSheetPreview } from "../TeamSheetPreview";
import { DETAIL_TITLE, formatRecord, percent } from "./metaShared";

const RESULT_TONE: Record<RunRound["result"], string> = {
  win: "text-green-700 dark:text-green-300",
  loss: "text-red-600 dark:text-red-300",
  tie: "text-zinc-600",
  bye: "text-zinc-500",
};

/** One run, a row per round: the result, the opponent's placing and team. */
export function TeamRun({ rounds }: { rounds: RunRound[] }) {
  const t = useMessages();
  const text = usePokemonText();
  return (
    <ol className="flex flex-col divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 bg-raised">
      {rounds.map(({ result, opponentPlacing, opponent }, index) => (
        <li key={index} className="flex items-center gap-2 px-2 py-1 text-sm sm:gap-3 sm:px-3">
          <span className="w-5 shrink-0 text-right text-xs text-zinc-500 tabular-nums">
            {index + 1}
          </span>
          <span className={cn("w-12 shrink-0 font-semibold", RESULT_TONE[result])}>
            {t.metagame.results[result]}
          </span>
          <span
            className="w-9 shrink-0 text-xs text-zinc-500 tabular-nums"
            title={opponentPlacing ? t.metagame.opponentFinish : undefined}
          >
            {opponentPlacing && t.metagame.rank(opponentPlacing)}
          </span>
          {opponent && (
            <span
              role="img"
              aria-label={opponent.map((species) => speciesLabel(text, species)).join(", ")}
              title={opponent.map((species) => speciesLabel(text, species)).join(" / ")}
              className="flex min-w-0 gap-0.5"
            >
              {opponent.map((species, slot) => (
                <span key={slot} className="relative h-8 w-8 shrink sm:h-9 sm:w-9">
                  <PokemonSprite species={species} fill icon />
                </span>
              ))}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

function MatchupList({
  title,
  matchups,
  tone,
  onOpenPokemon,
}: {
  title: string;
  matchups: Matchup[];
  tone: string;
  onOpenPokemon: (species: string) => void;
}) {
  const t = useMessages();
  const text = usePokemonText();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <h3 className={DETAIL_TITLE}>{title}</h3>
      {matchups.length === 0 ? (
        <p className="text-sm text-zinc-500">{t.metagame.noMatchups}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 bg-raised">
          {matchups.map(({ species, won, lost, winRate, clear }) => (
            <li key={species}>
              <button
                type="button"
                onClick={() => onOpenPokemon(species)}
                className="flex w-full items-center gap-2 px-2 py-1 text-left text-sm hover:bg-zinc-100"
              >
                <span className="relative h-9 w-9 shrink-0">
                  <PokemonSprite species={species} fill icon />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium text-zinc-900">
                    {speciesLabel(text, species)}
                  </span>
                  {!clear && (
                    <span className="text-[11px] text-zinc-500">{t.metagame.matchupHint}</span>
                  )}
                </span>
                <span className="shrink-0 text-xs text-zinc-500 tabular-nums">
                  {formatRecord({ wins: won, losses: lost, ties: 0 })}
                </span>
                <span
                  className={cn(
                    "w-10 shrink-0 text-right font-semibold tabular-nums",
                    clear ? tone : "text-zinc-500",
                  )}
                >
                  {percent(winRate)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The sheet most like everyone's, each Pokémon with how many run it and what else they run. */
export function TypicalSheet({ sheet }: { sheet: NonNullable<TeamResult["sheet"]> }) {
  const t = useMessages();
  const text = usePokemonText();
  const notes = Object.fromEntries(
    sheet.shares.map(({ item, moves, otherItems, otherMoves }, index) => {
      const others = [
        ...otherItems.map(({ name, share }) => `${text.item(name)} ${percent(share)}`),
        ...otherMoves.map(({ name, share }) => `${text.move(name)} ${percent(share)}`),
      ].join(", ");
      const shares = t.metagame.sheetShares(percent(item), percent(moves));
      return [index, others ? `${shares}\n${t.metagame.sheetOthers(others)}` : shares];
    }),
  );
  return (
    <div className="flex flex-col gap-1.5 pb-4">
      <h3 className={DETAIL_TITLE}>{t.metagame.typicalSheet}</h3>
      <p className="text-xs text-zinc-500">{t.metagame.typicalSheetHint}</p>
      <TeamSheetPreview pokemon={sheet.team} notes={notes} />
    </div>
  );
}

/** A common team's results over the whole regulation, every player who brought it together. */
export function TeamResults({
  result,
  onOpenPokemon,
}: {
  result: TeamResult;
  onOpenPokemon: (species: string) => void;
}) {
  const t = useMessages();
  const { losses, wins } = teamMatchups(result);
  return (
    <div className="flex flex-col gap-4 pb-4">
      <p className="text-sm text-zinc-600">
        {t.metagame.resultsSummary(
          result.copies,
          result.tournaments,
          formatRecord({ wins: result.won, losses: result.lost, ties: 0 }),
        )}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <MatchupList
          title={t.metagame.commonLosses}
          matchups={losses}
          tone="text-red-600 dark:text-red-300"
          onOpenPokemon={onOpenPokemon}
        />
        <MatchupList
          title={t.metagame.commonWins}
          matchups={wins}
          tone="text-green-700 dark:text-green-300"
          onOpenPokemon={onOpenPokemon}
        />
      </div>
      <p className="text-xs text-zinc-500">{t.metagame.matchupsNote}</p>
      <div className="flex flex-col gap-1.5">
        <h3 className={DETAIL_TITLE}>
          {t.metagame.bestRun(
            t.metagame.placing(result.best.placing),
            shortTournamentName(result.best.tournament),
            formatRecord(result.best.record),
          )}
        </h3>
        <TeamRun rounds={result.best.rounds} />
      </div>
    </div>
  );
}
