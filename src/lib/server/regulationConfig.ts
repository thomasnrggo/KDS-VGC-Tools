import { fromFirestoreFields } from "@/lib/meta/serverMeta";
import { applyRegulationConfig, type RegulationConfig } from "@/lib/regulationConfig";

/** How long a page keeps the regulation settings before reading them again (seconds). */
const REVALIDATE_SECONDS = 600;

/**
 * The admin's regulation settings (`appConfig/regulations`, public — see
 * firestore.rules), read over Firestore's REST API with the public web key,
 * cached for REVALIDATE_SECONDS, then applied to REGULATIONS. Null — the
 * regulations in code — when there's no doc yet or it can't be read (a page
 * never fails over this).
 */
export async function loadRegulationConfig(): Promise<RegulationConfig | null> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  let config: RegulationConfig | null = null;
  if (projectId && apiKey) {
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/appConfig/regulations`;
    try {
      const response = await fetch(url, {
        headers: { "X-Goog-Api-Key": apiKey },
        next: { revalidate: REVALIDATE_SECONDS },
      });
      if (response.ok) {
        const { fields } = (await response.json()) as { fields?: Record<string, never> };
        if (fields) config = fromFirestoreFields(fields) as RegulationConfig;
      }
    } catch (error) {
      console.error("[regulations] reading the settings failed:", error);
    }
  }
  applyRegulationConfig(config);
  return config;
}
