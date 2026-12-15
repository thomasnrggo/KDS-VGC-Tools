import { gunzipSync, gzipSync } from "node:zlib";
import type { OfficialPlayer } from "./officialTournament";

/**
 * How the metagame job stores an event's players: gzipped JSON in one bytes
 * field. As plain fields, ~970 teams outgrow Firestore's 1MB per document
 * (Las Vegas and Stuttgart, 980 each, couldn't be saved). Node only: nothing
 * but the job reads these documents.
 */
export function packPlayers<T extends { players?: OfficialPlayer[] }>(
  event: T,
): Omit<T, "players"> & { packedPlayers?: Buffer } {
  const { players, ...rest } = event;
  return players ? { ...rest, packedPlayers: gzipSync(JSON.stringify(players)) } : rest;
}

/** The event with its players back — as it is if saved before they were packed. */
export function unpackPlayers<T extends { packedPlayers?: Uint8Array; players?: OfficialPlayer[] }>(
  event: T,
): Omit<T, "packedPlayers"> {
  const { packedPlayers, ...rest } = event;
  if (!packedPlayers) return rest;
  return { ...rest, players: JSON.parse(gunzipSync(packedPlayers).toString("utf8")) };
}
