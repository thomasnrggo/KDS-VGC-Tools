import { topSortOrder } from "./opponent";
import { sameValue } from "./sameValue";
import type {
  EditedBy,
  GroupPlanDoc,
  MatchupPlan,
  Opponent,
  PrepGroup,
  SharedOpponent,
  SharedPlanDoc,
} from "@/types";

/** The id of your plan doc for one group opponent. */
export function groupPlanId(groupId: string, opponentId: string): string {
  return `${groupId}_${opponentId}`;
}

/**
 * Splits an opponent into the part the whole group shares and your private
 * plan doc (lead/back picks, Megas, notes). See docs/prep-groups.md.
 */
export function splitGroupOpponent(
  opponent: Opponent,
  groupId: string,
): { shared: SharedOpponent; plan: GroupPlanDoc } {
  const { plansByTeamId, copiedPlanFrom, ...shared } = opponent;
  const plan: GroupPlanDoc = {
    id: groupPlanId(groupId, opponent.id),
    groupId,
    opponentId: opponent.id,
    plansByTeamId,
    updatedAt: opponent.updatedAt,
  };
  if (copiedPlanFrom && Object.keys(copiedPlanFrom).length > 0)
    plan.copiedPlanFrom = copiedPlanFrom;
  return { shared, plan };
}

/** The reverse: a shared opponent with your plans (if any) — the shape the planner works with. */
export function mergeGroupOpponent(
  shared: SharedOpponent,
  plan: GroupPlanDoc | undefined,
): Opponent {
  const merged: Opponent = { ...shared, plansByTeamId: plan?.plansByTeamId ?? {} };
  if (plan?.copiedPlanFrom) merged.copiedPlanFrom = plan.copiedPlanFrom;
  return merged;
}

/**
 * On a collaborative team's group (PrepGroup.teamId): the opponent with the
 * team's plan taken from the shared plan doc — the one every member sees.
 * Without one yet, a private plan for the team (e.g. copied in from your
 * list) still shows, and becomes the shared one on its first edit.
 */
export function withSharedPlan(
  opponent: Opponent,
  teamId: string,
  shared: SharedPlanDoc | undefined,
): Opponent {
  if (!shared) return opponent;
  return { ...opponent, plansByTeamId: { ...opponent.plansByTeamId, [teamId]: shared.plan } };
}

/** The reverse, for saving: the opponent without the team's plan (what stays private). */
export function withoutSharedPlan(opponent: Opponent, teamId: string): Opponent {
  if (!(teamId in opponent.plansByTeamId)) return opponent;
  const plansByTeamId = { ...opponent.plansByTeamId };
  delete plansByTeamId[teamId];
  return { ...opponent, plansByTeamId };
}

/** Whether an edit changed the team's shared plan. */
export function sharedPlanChanged(
  before: Opponent | undefined,
  after: Opponent,
  teamId: string,
): boolean {
  const plan = after.plansByTeamId[teamId];
  if (!plan) return false;
  return !sameValue(before?.plansByTeamId[teamId] ?? null, plan);
}

/** The shared plan doc for an edited plan. */
export function toSharedPlanDoc(
  opponentId: string,
  plan: MatchupPlan,
  by: EditedBy,
  now: string,
): SharedPlanDoc {
  return { opponentId, plan, updatedBy: by, updatedAt: now };
}

/** Whether a split changed your plan doc — editing tags or the order shouldn't rewrite your plans. */
export function planChanged(before: Opponent | undefined, after: Opponent): boolean {
  if (!before) return Object.keys(after.plansByTeamId).length > 0 || !!after.copiedPlanFrom;
  return (
    JSON.stringify(before.plansByTeamId) !== JSON.stringify(after.plansByTeamId) ||
    JSON.stringify(before.copiedPlanFrom ?? null) !== JSON.stringify(after.copiedPlanFrom ?? null)
  );
}

/** Whether a shared field changed — editing your notes shouldn't rewrite the group's copy. */
export function sharedChanged(
  before: Opponent | undefined,
  after: Opponent,
  groupId: string,
): boolean {
  if (!before) return true;
  return (
    JSON.stringify(splitGroupOpponent({ ...before, updatedAt: "" }, groupId).shared) !==
    JSON.stringify(splitGroupOpponent({ ...after, updatedAt: "" }, groupId).shared)
  );
}

/** Who can remove an opponent from a group: whoever added it, and the group's owner. */
export function canRemoveGroupOpponent(
  opponent: Opponent,
  group: PrepGroup,
  uid: string | null | undefined,
): boolean {
  if (!uid) return false;
  return group.ownerUid === uid || opponent.addedBy === uid;
}

export function isGroupArchived(group: PrepGroup): boolean {
  return !!group.archivedAt;
}

/**
 * A copy of `opponent` for another list (your own, or a group): a new id,
 * at the top of the list, outside any variant group, with your plans.
 * `addedBy` is set for a group copy.
 */
export function copyOpponent(
  opponent: Opponent,
  newId: string,
  addedBy?: { uid: string; name?: string },
): Opponent {
  const now = new Date().toISOString();
  const copy: Opponent = {
    ...opponent,
    id: newId,
    sortOrder: Date.now(),
    createdAt: now,
    updatedAt: now,
  };
  delete copy.variantOf;
  delete copy.copiedPlanFrom;
  // Which of your lists it was in is yours: a copy joins the list it's added to.
  delete copy.listId;
  delete copy.addedBy;
  delete copy.addedByName;
  if (addedBy) {
    copy.addedBy = addedBy.uid;
    if (addedBy.name) copy.addedByName = addedBy.name;
  }
  return copy;
}

/**
 * The regulation after `regulationId` — the next newer one in REGULATIONS
 * (current first, then the past ones newest first), drafts left out — or
 * null when it's already the newest.
 */
export function nextRegulationId(
  regulations: { id: string; status?: string }[],
  regulationId: string,
): string | null {
  const index = regulations.findIndex((regulation) => regulation.id === regulationId);
  if (index <= 0) return null;
  const newer = regulations.slice(0, index).filter((regulation) => regulation.status !== "draft");
  return newer.at(-1)?.id ?? null;
}

/**
 * Copies of `main` and its variants for another regulation of the same list
 * (the original stays where it is), placed above everything already in it.
 * Plans, notes and tags come along. Empty when a copy (same name and roster)
 * is already there.
 */
export function copyOpponentToRegulation(
  main: Opponent,
  all: Opponent[],
  regulationId: string,
  newId: () => string,
): Opponent[] {
  const inTarget = all.filter((opponent) => opponent.regulationId === regulationId);
  const roster = (opponent: Opponent) => opponent.team.pokemon.map((mon) => mon.species).join("|");
  if (inTarget.some((o) => o.label === main.label && roster(o) === roster(main))) return [];
  const family = [main, ...all.filter((opponent) => opponent.variantOf === main.id)];
  return copyOpponentsInto(family, inTarget, newId).map((copy) => ({ ...copy, regulationId }));
}

/**
 * Copies of several opponents for another list (see copyOpponent), placed
 * above everything already in `target` in the same order as `selected`. A
 * variant copied along with its main stays its variant; one copied alone
 * becomes a main of its own.
 */
export function copyOpponentsInto(
  selected: Opponent[],
  target: Opponent[],
  newId: () => string,
  addedBy?: { uid: string; name?: string },
): Opponent[] {
  const ids = new Map(selected.map((opponent) => [opponent.id, newId()]));
  const top = topSortOrder(target);
  return selected.map((opponent, index) => {
    const copy = copyOpponent(opponent, ids.get(opponent.id)!, addedBy);
    copy.sortOrder = top + selected.length - index;
    const mainId = opponent.variantOf && ids.get(opponent.variantOf);
    if (mainId) copy.variantOf = mainId;
    return copy;
  });
}
