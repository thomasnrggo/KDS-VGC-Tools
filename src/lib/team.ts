import { parseTeam } from "./parseTeam";
import { generateId } from "./id";
import { REGULATIONS } from "@/data/regulations";
import type { ParsedPokemon, Team } from "@/types";
import { getMessages } from "./i18n/settings";
import { parseStatPoints } from "./stats/calculateFinalStats";

export function createTeam(rawPaste: string, name: string, regulationId: string): Team {
  return {
    id: generateId(),
    name,
    rawPaste,
    pokemon: parseTeam(rawPaste),
    regulationIds: [regulationId],
    // Date.now() is (in practice) always larger than any existing team's
    // sortOrder, new or migrated — see Team.sortOrder's doc comment for why
    // that's what puts a freshly created team at the top of the list.
    sortOrder: Date.now(),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Backfills/migrates `regulationIds` for teams saved before it existed or
 * before it was pluralized (was a single `regulationId` string), and
 * `sortOrder` for teams saved before manual reordering existed — storage
 * should always read through this rather than trusting IndexedDB's stored
 * shape (same reasoning as normalizeOpponent).
 */
export function normalizeTeam(team: Team): Team {
  let next = team;
  if (!Array.isArray(next.regulationIds) || next.regulationIds.length === 0) {
    const legacy = next as unknown as Team & { regulationId?: string };
    next = { ...next, regulationIds: [legacy.regulationId ?? REGULATIONS[0].id] };
    delete (next as Team & { regulationId?: string }).regulationId;
  }
  if (typeof next.sortOrder !== "number") {
    // The team's own updatedAt timestamp as a stand-in — preserves whatever
    // relative creation order these teams already had (older updatedAt =
    // smaller number = sorts lower), rather than assigning them all the same
    // value or an arbitrary one.
    next = { ...next, sortOrder: new Date(next.updatedAt).getTime() };
  }
  return next;
}

/**
 * Tags `team` as also legal under `regulationId` (no-op if already tagged) —
 * the "promote"/"migrate" action from a team's row menu. Callers should
 * check isTeamLegalUnderRegulation first; this function itself doesn't
 * validate, so it stays usable for the (rarer) case of deliberately tagging
 * an override.
 */
export function addRegulationTag(team: Team, regulationId: string): Team {
  if (team.regulationIds.includes(regulationId)) return team;
  return { ...team, regulationIds: [...team.regulationIds, regulationId] };
}

/** Untags `team` from `regulationId` — a no-op if it would leave the team with zero regulations (every team must stay usable under at least one). */
export function removeRegulationTag(team: Team, regulationId: string): Team {
  if (team.regulationIds.length <= 1) return team;
  return { ...team, regulationIds: team.regulationIds.filter((id) => id !== regulationId) };
}

export function archiveTeam(team: Team): Team {
  return { ...team, archivedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
}

export function unarchiveTeam(team: Team): Team {
  // `delete`, not `archivedAt: undefined` — Firestore's setDoc (see
  // teamsSync.push) rejects `undefined` field values outright, so the key
  // has to be removed entirely rather than nulled out.
  const updated = { ...team, updatedAt: new Date().toISOString() };
  delete updated.archivedAt;
  return updated;
}

/**
 * A copy of `team` under `name` — same roster, notes, combinations and calcs,
 * but a new id, active (even when copying an archived team), unshared (the
 * share link stays with the original), without its snapshots, and at the top
 * of the list.
 */
export function duplicateTeam(team: Team, name: string): Team {
  // `delete`, not `undefined` — see unarchiveTeam.
  const copy: Team = {
    ...team,
    id: generateId(),
    name,
    sortOrder: Date.now(),
    updatedAt: new Date().toISOString(),
  };
  delete copy.share;
  delete copy.archivedAt;
  // A copy of a collaborative team is your own (see docs/collaborative-teams.md).
  delete copy.collab;
  // A new team starts its own history (src/lib/teamSnapshots.ts).
  delete copy.snapshots;
  return copy;
}

/**
 * Marks a complete team a work in progress by hand (true), or clears that
 * mark (false). An incomplete team is WIP regardless — the mark can't make
 * it finished.
 */
export function setTeamWip(team: Team, wip: boolean): Team {
  // `delete`, not `wip: undefined` — see unarchiveTeam.
  const updated: Team = { ...team, updatedAt: new Date().toISOString() };
  if (wip) updated.wip = true;
  else delete updated.wip;
  return updated;
}

/** Whether the team's only WIP because it was marked by hand — so the mark can be cleared. */
export function isMarkedWip(team: Team): boolean {
  return team.wip === true && !looksWip(team);
}

/** How many Pokémon a box holds — a team holds six. */
export const MAX_BOX_SIZE = 30;
/** How many Pokémon a team holds. */
export const MAX_TEAM_SIZE = 6;

/** Whether this is a box (Team.box) rather than a team. */
export function isBox(team: Team): boolean {
  return team.box === true;
}

/** How many Pokémon `team` can hold: 30 for a box, 6 for a team. */
export function maxPokemon(team: Team): number {
  return isBox(team) ? MAX_BOX_SIZE : MAX_TEAM_SIZE;
}

/** A new, empty box named `name` in `regulationId`. */
export function createBox(name: string, regulationId: string): Team {
  return { ...createTeam("", name, regulationId), box: true };
}

export function isTeamArchived(team: Team): boolean {
  return !!team.archivedAt;
}

/**
 * A team still being built (shown as WIP, and under My Teams' Work in
 * progress): fewer than six Pokémon, or one with no moves or no Stat Points
 * spent — or a complete one marked WIP by hand (Team.wip).
 */
export function isTeamWip(team: Team): boolean {
  // A box is never finished — and never a work in progress either.
  if (isBox(team)) return false;
  return team.wip === true || looksWip(team);
}

/** Whether a team looks unfinished: fewer than six Pokémon, or one with no moves or no Stat Points spent. */
export function looksWip(team: Team): boolean {
  const members = team.pokemon.filter((mon) => mon.species);
  return (
    members.length < 6 ||
    members.some(
      (mon) =>
        !(mon.moves ?? []).some((move) => move.trim()) ||
        Object.values(parseStatPoints(mon.evs)).every((points) => points === 0),
    )
  );
}

/**
 * Applies a drag-and-drop reorder — `orderedIds` is the *visible* team list
 * (one regulation/tab, so `teams` doesn't have to be the full set) in its
 * new top-to-bottom order. Reassigns only the sortOrder values that same set
 * of teams already held (highest first, matching sortByCustomOrder's
 * descending sort), so a team outside `orderedIds` — a different
 * regulation's teams, or the other Active/Archived tab — never has its own
 * sortOrder touched, regardless of what numeric range it happens to occupy.
 * Returns just the (id, updated Team) pairs that actually changed, ready to
 * persist and merge back into the full team list.
 */
export function reorderTeams(teams: Team[], orderedIds: string[]): Team[] {
  const byId = new Map(teams.map((team) => [team.id, team]));
  const sortOrders = orderedIds
    .map((id) => byId.get(id)?.sortOrder)
    .filter((value): value is number => typeof value === "number")
    .sort((a, b) => b - a);
  // Teams that share a value (same creation time, or saved that way) can't be
  // put in order by swapping it — each takes one below the one above instead.
  for (let i = 1; i < sortOrders.length; i++) {
    if (sortOrders[i] >= sortOrders[i - 1]) sortOrders[i] = sortOrders[i - 1] - 1;
  }

  const now = new Date().toISOString();
  return orderedIds.flatMap((id, index) => {
    const team = byId.get(id);
    const sortOrder = sortOrders[index];
    if (!team || sortOrder === undefined || team.sortOrder === sortOrder) return [];
    return [{ ...team, sortOrder, updatedAt: now }];
  });
}

/** Returns an error message if the parsed roster isn't a valid VGC team, or null if it's fine. */
export function validateTeamSize(pokemon: ParsedPokemon[]): string | null {
  if (pokemon.length === 0) {
    return getMessages().errors.emptyTeamPaste;
  }
  if (pokemon.length > 6) {
    return getMessages().errors.tooManyPokemon(pokemon.length);
  }
  return null;
}
