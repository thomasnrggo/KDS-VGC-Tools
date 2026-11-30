"use client";

import { pickableRegulations } from "@/lib/regulationConfig";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { useMessages } from "@/hooks/useLanguage";
import { Select } from "./Select";

interface RegulationSelectProps {
  value: string;
  onChange: (regulationId: string) => void;
}

/** The "Regulation M-C ⌄" pill the list pages (My Teams, Matchup Planner, Tournaments, Speed Tiers) filter by. */
export function RegulationSelect({ value, onChange }: RegulationSelectProps) {
  const t = useMessages();
  // A draft regulation (Admin → Regulations) is for staff only.
  const { isStaff } = useIsAdmin();
  return (
    <Select
      value={value}
      onChange={onChange}
      ariaLabel={t.common.regulation}
      options={pickableRegulations(isStaff).map((regulation) => ({
        value: regulation.id,
        label:
          regulation.status === "draft"
            ? t.common.draftRegulation(t.common.regulationLabel(regulation.label))
            : t.common.regulationLabel(regulation.label),
      }))}
    />
  );
}
