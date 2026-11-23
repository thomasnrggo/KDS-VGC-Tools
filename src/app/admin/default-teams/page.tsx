"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { usePokemonText } from "@/hooks/useLanguage";
import { useMeta } from "@/hooks/useMeta";
import { useMetaSpreads } from "@/hooks/useMetaSpreads";
import { resolveCurrentSeasonId } from "@/hooks/useSeasons";
import { getMetaTeamUsage, getSeasons, saveSeason } from "@/lib/firebase";
import {
  defaultTeams,
  eventWinners,
  metaTeamLabel,
  metaTeamPokemon,
  MIN_WIN_RATE_ROUNDS,
  sortMetaTeams,
  teamUsageLookup,
  type DefaultTeamUsage,
  type MetaTeamSort,
  teamSpeciesKey,
  withDefaultTeam,
  withoutDefaultTeam,
} from "@/lib/defaultTeams";
import { shortTournamentName, type MetaTeamUsageDocument } from "@/lib/meta/metaDocument";
import type { MetaTeam } from "@/lib/meta/aggregateMeta";
import { parseTeam } from "@/lib/parseTeam";
import { teamMatchesSearch } from "@/lib/pokemonMatchesQuery";
import { REGULATIONS } from "@/data/regulations";
import { AuthMenu } from "@/components/AuthMenu";
import { Button, TextAction, TogglePill } from "@/components/Button";
import { ItemIcon } from "@/components/ItemIcon";
import { Modal, ModalActions, ModalDescription, ModalTitle } from "@/components/Modal";
import { PokemonSprite } from "@/components/PokemonSprite";
import { SearchField } from "@/components/SearchField";
import { Select } from "@/components/Select";
import { Textarea } from "@/components/Textarea";
import { toast } from "@/components/Toast";
import { cn } from "@/lib/utils";
import type { ParsedPokemon, Season } from "@/types";

const SECTION_TITLE = "text-xs font-semibold tracking-wide text-zinc-500 uppercase";
const INPUT =
  "min-w-0 rounded-md border border-zinc-300 bg-field px-2 py-1 text-sm text-zinc-900 focus:ring-2 focus:ring-zinc-400 focus:outline-none";

function regulationLabel(id: string) {
  return REGULATIONS.find((regulation) => regulation.id === id)?.label ?? id;
}

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

/** A row of the right column: a common meta team, or an event's winner. */
interface MetaRow {
  /** Unique in the list. */
  id: string;
  /** teamSpeciesKey, to match the default teams. */
  key: string;
  pokemon: Pick<ParsedPokemon, "species" | "item">[];
  /** The events it won (short names). */
  won: string[];
  info: ReactNode;
  /** The name it's suggested to get when added. */
  label: string;
  /** Where its sets come from. */
  note: string;
  /** Its full team, to add. */
  build: () => ParsedPokemon[];
}

/** "🏆 Winner · Puebla" — the team won those events (with a matched team sheet). */
function WinnerLabel({ events }: { events: string[] }) {
  if (events.length === 0) return null;
  return (
    <span
      title={`Won ${events.join(", ")}`}
      className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
    >
      🏆 Winner · {events.join(", ")}
    </span>
  );
}

/**
 * A default team's usage: how many brought it (and made the top cut, won, its
 * best finish) — or, not brought as is, the closest team that was (five of
 * its six). Green when it's still brought, grey when it isn't.
 */
function UsageLabel({ usage, minTeams }: { usage: DefaultTeamUsage; minTeams: number }) {
  const { entry, closest } = usage;
  if (entry) {
    const rate = entry.played ? ` · ${percent(entry.won / entry.played)} win rate` : "";
    return (
      <span
        title={`Best finish #${entry.best}`}
        className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 tabular-nums dark:bg-emerald-950/50 dark:text-emerald-300"
      >
        {entry.teams} {entry.teams === 1 ? "player" : "players"} · {entry.top} in top cut{rate}
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-500 tabular-nums">
      {/* Trimmed to fit (fitTeamUsage): teams brought fewer times aren't listed. */}
      {minTeams > 1 ? `Brought by fewer than ${minTeams}` : "Not brought"}
      {closest &&
        ` · closest (5 of 6): ${closest.teams} ${closest.teams === 1 ? "player" : "players"}, ${closest.top} in top cut`}
    </span>
  );
}

/** A team's six, with their items, as on the Strategy tab's "Add a team" list. */
function TeamSprites({ pokemon }: { pokemon: Pick<ParsedPokemon, "species" | "item">[] }) {
  return (
    <span className="flex shrink-0">
      {pokemon.map((mon, index) => (
        <span key={index} className="relative">
          <PokemonSprite species={mon.species} item={mon.item} size={36} />
          {mon.item && (
            <span className="absolute -right-0.5 -bottom-0.5">
              <ItemIcon item={mon.item} size={14} />
            </span>
          )}
        </span>
      ))}
    </span>
  );
}

/**
 * The Matchup Planner's default teams — a season's "Load default set"
 * (Season.rawPaste) — one team at a time, beside the metagame's common
 * teams from event data: which defaults are still common, and adding a
 * common team (from a finalist's team sheet, else each Pokémon's most
 * common set) or removing a default. The season's dates and the raw text
 * stay on /admin/seasons.
 */
export default function AdminDefaultTeamsPage() {
  const { user, isLoading: isAuthLoading, signInWithGoogle, signOut } = useAuth();
  const { isStaff, isLoading: roleLoading } = useIsAdmin();
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);
  // The common team being added: its key and the name it'll get.
  const [adding, setAdding] = useState<{ key: string; label: string } | null>(null);
  const [scope, setScope] = useState<"recent" | "all" | "winners">("recent");
  // Top cut first: the teams that do well, not only the ones brought most.
  const [sortBy, setSortBy] = useState<MetaTeamSort>("topCut");
  const [paste, setPaste] = useState<{ label: string; text: string } | null>(null);
  // A search per column: a team's name, or Pokémon and items ("garchomp incineroar").
  const [defaultQuery, setDefaultQuery] = useState("");
  const [metaQuery, setMetaQuery] = useState("");
  const pokemonText = usePokemonText();

  useEffect(() => {
    if (!isStaff) return;
    let cancelled = false;
    getSeasons()
      .then((loaded) => {
        if (!cancelled) setSeasons(loaded);
      })
      .catch((error) => {
        console.error("[admin/default-teams] load failed:", error);
        toast.error("Couldn't load seasons.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isStaff]);

  const sorted = [...seasons].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const currentId = resolveCurrentSeasonId(seasons);
  const season = sorted.find((entry) => entry.id === (pickedId ?? currentId)) ?? sorted[0];
  const regulationId = season?.regulationId;
  const { meta, isLoading: metaLoading } = useMeta(regulationId);
  const { spreads } = useMetaSpreads(regulationId);
  // Every full team's usage (the metagame job's teamUsage document), for the
  // default teams' numbers — null until loaded, or before the job has written it.
  const [usageDoc, setUsageDoc] = useState<{
    regulationId: string;
    value: { all: MetaTeamUsageDocument; recent: MetaTeamUsageDocument } | null;
  } | null>(null);
  useEffect(() => {
    if (!regulationId || !isStaff) return;
    let cancelled = false;
    getMetaTeamUsage(regulationId)
      .catch((error) => {
        console.error("[admin/default-teams] team usage load failed:", error);
        return null;
      })
      .then((value) => {
        if (!cancelled) setUsageDoc({ regulationId, value });
      });
    return () => {
      cancelled = true;
    };
  }, [regulationId, isStaff]);
  const teamUsage = usageDoc && usageDoc.regulationId === regulationId ? usageDoc.value : null;

  const teams = season ? defaultTeams(season.rawPaste) : [];
  const recent = meta?.official.recent?.combos?.teams;
  const isRecent = scope === "recent" && !!recent;
  const commonTeams: MetaTeam[] = sortMetaTeams(
    (isRecent ? recent : meta?.official.combos?.teams) ?? [],
    sortBy,
  );
  // The default teams' usage in the same slice as the right column (the whole
  // regulation for Winners).
  const usageSlice = teamUsage ? (isRecent ? teamUsage.recent : teamUsage.all) : null;
  const usageOf = usageSlice ? teamUsageLookup(usageSlice) : null;
  // Teams in the slice's top cut, to turn a team's top-cut share into a count.
  const topTeams = (isRecent ? meta?.official.recent?.topTeams : meta?.official.topTeams) ?? 0;
  const commonByKey = new Map(commonTeams.map((team) => [teamSpeciesKey(team.species), team]));
  const defaultKeys = new Set(teams.map((team) => team.key));
  const winners = meta ? eventWinners(meta) : [];
  /** The events a team (by teamSpeciesKey) won, by short name. */
  const wonBy = (key: string) =>
    winners
      .filter((winner) => winner.key === key)
      .map((winner) => shortTournamentName(winner.tournament.title));

  // The right column's rows: the common teams (recent events or the whole
  // regulation), or each event's winner.
  const rows: MetaRow[] =
    scope === "winners"
      ? winners.map((winner) => ({
          id: `${winner.tournament.id}-${winner.key}`,
          key: winner.key,
          pokemon: winner.team,
          // Its row already names the event: the label only for any other event it won.
          won: wonBy(winner.key).filter(
            (name) => name !== shortTournamentName(winner.tournament.title),
          ),
          info: (
            <>
              {shortTournamentName(winner.tournament.title)} · {winner.tournament.endDate} ·{" "}
              {winner.record.wins}–{winner.record.losses}
              {winner.record.ties > 0 && `–${winner.record.ties}`} · {winner.tournament.teams}{" "}
              players
            </>
          ),
          label: `${winner.team
            .slice(0, 3)
            .map((mon) => mon.species)
            .join(" ")} (${shortTournamentName(winner.tournament.title)} winner)`,
          note: "Sets from the winner's open team sheet.",
          build: () => winner.team,
        }))
      : commonTeams.map((team) => {
          const key = teamSpeciesKey(team.species);
          const source = meta ? metaTeamPokemon(team, meta, spreads) : null;
          return {
            id: key,
            key,
            pokemon: source?.pokemon.length
              ? source.pokemon
              : team.species.map((species) => ({ species })),
            won: wonBy(key),
            info: (
              <>
                {team.teams} teams · {Math.round(team.topUsage * topTeams)} in top cut
                {team.winRate !== null && ` · ${percent(team.winRate)} win rate`} · best #
                {team.best.placing} {shortTournamentName(team.best.tournament)}
              </>
            ),
            label: metaTeamLabel(team, shortTournamentName),
            note:
              source?.source === "finalist"
                ? "Sets from a finalist's open team sheet with exactly these Pokémon."
                : "Sets: each Pokémon's most common item, moves and ability, with the meta spread (or an estimated one).",
            build: () => source?.pokemon ?? [],
          };
        });

  // Searched; a default team keeps its place in the set (its index), for Remove.
  const visibleDefaults = teams
    .map((team, index) => ({ team, index }))
    .filter(({ team }) =>
      teamMatchesSearch({ name: team.label, pokemon: team.pokemon }, defaultQuery, pokemonText),
    );
  const visibleRows = rows.filter((row) =>
    teamMatchesSearch({ pokemon: row.pokemon as ParsedPokemon[] }, metaQuery, pokemonText),
  );

  async function save(rawPaste: string, message: string) {
    if (!season) return false;
    const next = { ...season, rawPaste };
    setIsSaving(true);
    try {
      await saveSeason(next);
      setSeasons((current) => current.map((entry) => (entry.id === next.id ? next : entry)));
      toast.success(message);
      return true;
    } catch (error) {
      console.error("[admin/default-teams] save failed:", error);
      toast.error("Couldn't save the default teams.");
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  async function addRow(row: MetaRow, label: string) {
    if (!season) return;
    const pokemon = row.build();
    if (pokemon.length === 0) {
      toast.error("No sets found for this team's Pokémon.");
      return;
    }
    const name = label.trim() || row.label;
    if (await save(withDefaultTeam(season.rawPaste, name, pokemon), `Added ${name}`)) {
      setAdding(null);
    }
  }

  async function addPasted() {
    if (!season || !paste) return;
    const pokemon = parseTeam(paste.text);
    if (pokemon.length === 0) {
      toast.error("No Pokémon found in that paste.");
      return;
    }
    const name = paste.label.trim() || pokemon.map((mon) => mon.species).join(" ");
    if (await save(withDefaultTeam(season.rawPaste, name, pokemon), `Added ${name}`)) {
      setPaste(null);
    }
  }

  async function confirmRemove() {
    if (!season || removing === null) return;
    const name = teams[removing]?.label ?? "team";
    setRemoving(null);
    await save(withoutDefaultTeam(season.rawPaste, removing), `Removed ${name}`);
  }

  if (isAuthLoading) return null;

  if (!user) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-zinc-700">Sign in to continue.</p>
        <Button onClick={signInWithGoogle}>Sign in with Google</Button>
      </div>
    );
  }

  if (roleLoading) return null;

  if (!isStaff) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="text-lg font-semibold text-zinc-900">Not authorized</p>
        <p className="text-sm text-zinc-600">
          This page is only available to moderators and admins.
        </p>
        <Link href="/matchup-planner" className="text-sm font-medium text-zinc-600 hover:underline">
          ← Back to Matchup Planner
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-zinc-200 bg-chrome-600 px-6 py-4">
        <div className="flex items-center gap-4">
          <Link
            href="/matchup-planner"
            className="text-sm font-medium text-zinc-100 hover:text-white"
          >
            ← Matchup Planner
          </Link>
          <h1 className="text-lg font-semibold text-white">Admin: Default teams</h1>
          <Link
            href="/admin/seasons"
            className="text-sm font-medium text-zinc-100 hover:text-white"
          >
            Seasons →
          </Link>
        </div>
        <AuthMenu
          user={user}
          isLoading={isAuthLoading}
          onSignIn={signInWithGoogle}
          onSignOut={signOut}
        />
      </header>

      <div className="flex flex-col gap-6 p-6">
        <div className="flex flex-wrap items-center gap-3">
          <p className="max-w-2xl text-sm text-zinc-600">
            The teams the Matchup Planner&apos;s &ldquo;Load default set&rdquo; adds as opponents,
            beside the metagame&apos;s most common teams from event results.
          </p>
          {sorted.length > 0 && season && (
            <Select
              variant="pill"
              ariaLabel="Season"
              value={season.id}
              onChange={(id) => {
                setPickedId(id);
                setAdding(null);
              }}
              options={sorted.map((entry) => ({
                value: entry.id,
                label: `${entry.label} · ${regulationLabel(entry.regulationId)}${
                  entry.id === currentId ? " (current)" : ""
                }`,
              }))}
              className="ml-auto"
            />
          )}
        </div>

        {isLoading ? (
          <p className="text-sm text-zinc-500">Loading…</p>
        ) : !season ? (
          <p className="text-sm text-zinc-500">
            No seasons yet — add one on{" "}
            <Link href="/admin/seasons" className="underline">
              Seasons
            </Link>
            .
          </p>
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            {/* The season's default teams. */}
            <section aria-label="Default teams" className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <h2 className={SECTION_TITLE}>
                  Default teams ·{" "}
                  {visibleDefaults.length === teams.length
                    ? teams.length
                    : `${visibleDefaults.length} of ${teams.length}`}
                </h2>
                {!paste && (
                  <TextAction
                    className="ml-auto text-xs"
                    onClick={() => setPaste({ label: "", text: "" })}
                  >
                    + Add from a paste
                  </TextAction>
                )}
              </div>

              {paste && (
                <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-raised p-3">
                  <input
                    value={paste.label}
                    onChange={(event) => setPaste({ ...paste, label: event.target.value })}
                    placeholder="Team name"
                    aria-label="Team name"
                    maxLength={80}
                    className={INPUT}
                  />
                  <Textarea
                    value={paste.text}
                    onChange={(event) => setPaste({ ...paste, text: event.target.value })}
                    rows={8}
                    placeholder="One team's Showdown paste"
                    aria-label="Team paste"
                  />
                  <div className="flex gap-2">
                    <Button onClick={addPasted} disabled={isSaving || !paste.text.trim()}>
                      Add team
                    </Button>
                    <Button variant="outline" onClick={() => setPaste(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {teams.length > 0 && (
                <SearchField
                  query={defaultQuery}
                  onQueryChange={setDefaultQuery}
                  placeholder="Search by name, Pokémon or item"
                  ariaLabel="Search default teams"
                />
              )}

              {teams.length === 0 ? (
                <p className="text-sm text-zinc-500">No default teams in this season yet.</p>
              ) : visibleDefaults.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  No default teams match “{defaultQuery.trim()}”.
                </p>
              ) : (
                <ul className="flex flex-col divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-raised">
                  {visibleDefaults.map(({ team, index }) => {
                    const common = commonByKey.get(team.key);
                    return (
                      <li key={`${team.label}-${index}`} className="flex flex-col gap-1.5 p-3">
                        <div className="flex items-center gap-2">
                          <span className="min-w-0 truncate text-sm font-semibold text-zinc-900">
                            {team.label}
                          </span>
                          {usageOf ? (
                            <UsageLabel
                              usage={usageOf(team.key)}
                              minTeams={usageSlice?.minTeams ?? 1}
                            />
                          ) : common ? (
                            <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                              Common · {common.teams} teams
                            </span>
                          ) : (
                            meta && (
                              <span className="shrink-0 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-500">
                                Not a common team
                              </span>
                            )
                          )}
                          <WinnerLabel events={wonBy(team.key)} />
                          <TextAction
                            className="ml-auto text-xs text-red-600 hover:text-red-700"
                            onClick={() => setRemoving(index)}
                            disabled={isSaving}
                          >
                            Remove
                          </TextAction>
                        </div>
                        <TeamSprites pokemon={team.pokemon} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* The metagame's common teams for the season's regulation. */}
            <section aria-label="Common meta teams" className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className={SECTION_TITLE}>
                  Common in the meta · {regulationLabel(season.regulationId)}
                </h2>
                <div className="ml-auto flex gap-1.5">
                  {(
                    [
                      ...(recent ? [["recent", "Recent events"] as const] : []),
                      ["all", "Whole regulation"],
                      ["winners", "Winners"],
                    ] as const
                  ).map(([value, label]) => (
                    <TogglePill
                      key={value}
                      active={scope === value || (value === "all" && scope === "recent" && !recent)}
                      onClick={() => {
                        setScope(value);
                        setAdding(null);
                      }}
                      className="px-3 py-1 text-xs"
                    >
                      {label}
                    </TogglePill>
                  ))}
                </div>
              </div>

              {/* The search, and the sort beside it (not for Winners, newest event first). */}
              <div className="flex items-center gap-3">
                <SearchField
                  query={metaQuery}
                  onQueryChange={setMetaQuery}
                  placeholder="Search by Pokémon or item"
                  ariaLabel="Search meta teams"
                  className="min-w-0 flex-1"
                />
                {scope !== "winners" && (
                  <label className="flex shrink-0 items-center gap-1.5 text-xs text-zinc-500">
                    Sort by
                    <Select
                      variant="compact"
                      value={sortBy}
                      onChange={(value) => setSortBy(value as MetaTeamSort)}
                      title={
                        sortBy === "topCut"
                          ? "How many made the top cut with it"
                          : sortBy === "usage"
                            ? "How many players brought it"
                            : `Win rate — teams with fewer than ${MIN_WIN_RATE_ROUNDS} games go last`
                      }
                      options={[
                        { value: "topCut", label: "Top cut" },
                        { value: "usage", label: "Usage" },
                        { value: "winRate", label: "Win rate" },
                      ]}
                    />
                  </label>
                )}
              </div>

              {metaLoading && !meta ? (
                <p className="text-sm text-zinc-500">Loading the metagame…</p>
              ) : rows.length > 0 && visibleRows.length === 0 ? (
                <p className="text-sm text-zinc-500">No teams match “{metaQuery.trim()}”.</p>
              ) : rows.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  {scope === "winners"
                    ? "No event winners with a matched team sheet yet."
                    : "No common teams for this regulation yet (it needs event results)."}
                </p>
              ) : (
                <ul className="flex flex-col divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-raised">
                  {visibleRows.map((row) => {
                    const isDefault = defaultKeys.has(row.key);
                    const isAdding = adding?.key === row.id;
                    return (
                      <li key={row.id} className="flex flex-col gap-1.5 p-3">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <TeamSprites pokemon={row.pokemon} />
                          <span className="text-xs text-zinc-500 tabular-nums">{row.info}</span>
                          <WinnerLabel events={row.won} />
                          {isDefault ? (
                            <span className="ml-auto shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                              ✓ In default set
                            </span>
                          ) : (
                            !isAdding && (
                              <TextAction
                                className="ml-auto text-xs"
                                disabled={isSaving}
                                onClick={() => setAdding({ key: row.id, label: row.label })}
                              >
                                + Add
                              </TextAction>
                            )
                          )}
                        </div>
                        {isAdding && adding && (
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center gap-2">
                              <input
                                value={adding.label}
                                onChange={(event) =>
                                  setAdding({ ...adding, label: event.target.value })
                                }
                                onKeyDown={(event) => {
                                  if (event.key === "Enter") addRow(row, adding.label);
                                  if (event.key === "Escape") setAdding(null);
                                }}
                                aria-label="Team name"
                                maxLength={80}
                                autoFocus
                                className={cn(INPUT, "flex-1")}
                              />
                              <Button onClick={() => addRow(row, adding.label)} disabled={isSaving}>
                                Add
                              </Button>
                              <Button variant="outline" onClick={() => setAdding(null)}>
                                Cancel
                              </Button>
                            </div>
                            <p className="text-xs text-zinc-500">{row.note}</p>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>

      {removing !== null && teams[removing] && (
        <Modal onClose={() => setRemoving(null)} labelledBy="remove-default-team-title">
          <ModalTitle id="remove-default-team-title">Remove {teams[removing].label}?</ModalTitle>
          <ModalDescription>
            It won&apos;t be in this season&apos;s default set any more. Opponents people already
            loaded from it stay as they are.
          </ModalDescription>
          <ModalActions>
            <Button variant="danger" onClick={confirmRemove}>
              Remove
            </Button>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              Cancel
            </Button>
          </ModalActions>
        </Modal>
      )}
    </div>
  );
}
