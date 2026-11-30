import { deleteField, doc, FieldPath, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { db } from "./firestore";
import type { RegulationConfig, RegulationConfigEntry } from "@/lib/regulationConfig";

/**
 * The admin's regulation settings (see src/lib/regulationConfig.ts) — one
 * public doc in the everyone-reads `appConfig` collection, written only by
 * admins (see firestore.rules), edited at /admin/regulations.
 */
const REGULATIONS_DOC = doc(db, "appConfig", "regulations");

/** A missing doc is no settings (the regulations in code). */
export async function getRegulationConfig(): Promise<RegulationConfig> {
  const snap = await getDoc(REGULATIONS_DOC);
  return snap.exists() ? (snap.data() as RegulationConfig) : {};
}

/** Saves one regulation (new or edited). */
export async function saveRegulation(entry: RegulationConfigEntry): Promise<void> {
  await setDoc(REGULATIONS_DOC, { regulations: { [entry.id]: entry } }, { merge: true });
}

/** Removes a regulation made here. */
export async function deleteRegulation(id: string): Promise<void> {
  await updateDoc(REGULATIONS_DOC, new FieldPath("regulations", id), deleteField());
}

/** Makes a regulation the current one. */
export async function setCurrentRegulation(id: string): Promise<void> {
  await setDoc(REGULATIONS_DOC, { currentId: id }, { merge: true });
}
