import { doc, getDoc } from "firebase/firestore";
import { db } from "./firestore";
import type { MetaArchetypes } from "@/lib/archetypes/aggregateArchetypes";
import {
  metaAllId,
  metaResultsId,
  type MetaAllDocument,
  type MetaDocument,
  type MetaResultsDocument,
  type MetaSource,
  type MetaTeamUsageDocument,
  type MetaTournamentDocument,
} from "@/lib/meta/metaDocument";

/**
 * The metagame summary for a regulation — public, written only by the
 * metagame job (scripts/update-meta.mjs; see firestore.rules). Null when the
 * job hasn't covered that regulation yet.
 */
const META_COLLECTION = "meta";

export async function getMeta(regulationId: string): Promise<MetaDocument | null> {
  const snap = await getDoc(doc(db, META_COLLECTION, regulationId));
  return snap.exists() ? (snap.data() as MetaDocument) : null;
}

/** A regulation's official and community tournaments together, or null before the job has written them. */
export async function getMetaAll(regulationId: string): Promise<MetaAllDocument | null> {
  const snap = await getDoc(doc(db, META_COLLECTION, metaAllId(regulationId)));
  return snap.exists() ? (snap.data() as MetaAllDocument) : null;
}

/** How the common full teams did, or null before the job has written it. */
export async function getMetaResults(
  regulationId: string,
  source: MetaSource,
): Promise<MetaResultsDocument | null> {
  const snap = await getDoc(doc(db, META_COLLECTION, metaResultsId(regulationId, source)));
  return snap.exists() ? (snap.data() as MetaResultsDocument) : null;
}

/** One event's own summary (see the metagame job), or null if there isn't one. */
export async function getMetaTournament(
  regulationId: string,
  tournamentId: string,
): Promise<MetaTournamentDocument | null> {
  const snap = await getDoc(doc(db, META_COLLECTION, regulationId, "tournaments", tournamentId));
  return snap.exists() ? (snap.data() as MetaTournamentDocument) : null;
}

/**
 * A regulation's archetype totals and label vs label results (the metagame
 * job's `aggregateArchetypes`), or null before the job has written them.
 */
export async function getMetaArchetypes(regulationId: string): Promise<MetaArchetypes | null> {
  const snap = await getDoc(doc(db, META_COLLECTION, regulationId, "archetypes", "summary"));
  return snap.exists() ? (snap.data() as MetaArchetypes) : null;
}

/** Every full team's usage over the whole regulation and the recent events (the metagame job's `aggregateTeamUsage`) — staff only; null before the job has written them. */
export async function getMetaTeamUsage(
  regulationId: string,
): Promise<{ all: MetaTeamUsageDocument; recent: MetaTeamUsageDocument } | null> {
  const [all, recent] = await Promise.all(
    ["all", "recent"].map((slice) =>
      getDoc(doc(db, META_COLLECTION, regulationId, "teamUsage", slice)),
    ),
  );
  if (!all.exists() || !recent.exists()) return null;
  return {
    all: all.data() as MetaTeamUsageDocument,
    recent: recent.data() as MetaTeamUsageDocument,
  };
}
