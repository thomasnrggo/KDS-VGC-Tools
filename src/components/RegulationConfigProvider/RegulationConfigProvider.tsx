"use client";

import type { ReactNode } from "react";
import { applyRegulationConfig, type RegulationConfig } from "@/lib/regulationConfig";

/**
 * Applies the admin's regulation settings (read by the root layout on the
 * server) to REGULATIONS before anything under it renders — on the server
 * and in the browser alike, so both see the same list.
 */
export function RegulationConfigProvider({
  config,
  children,
}: {
  config: RegulationConfig | null;
  children: ReactNode;
}) {
  applyRegulationConfig(config);
  return children;
}
