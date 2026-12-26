"use client";

import { Select } from "@/components/Select";
import { useState } from "react";
import { defaultDecision, type ImportDecision, type ImportRow } from "@/lib/opponentImport";
import { Modal, ModalDescription, ModalTitle } from "../Modal";
import { TeamRoster } from "../TeamRoster";
import { useMessages } from "@/hooks/useLanguage";
import { cn } from "@/lib/utils";
import { Button } from "@/components/Button";

interface ImportReviewProps {
  rows: ImportRow[];
  onConfirm: (decisions: ImportDecision[]) => void;
  onCancel: () => void;
}

const NEW = "new";
const SKIP = "skip";

function decisionValue(decision: ImportDecision): string {
  return decision.action === "variant" ? String(decision.candidateIndex) : decision.action;
}

function decisionFromValue(value: string): ImportDecision {
  if (value === NEW) return { action: "new" };
  if (value === SKIP) return { action: "skip" };
  return { action: "variant", candidateIndex: Number(value) };
}

/**
 * The import step that asks before grouping: lists every incoming team with
 * what will happen to it — duplicates and unparseable teams are skipped
 * (shown, not editable), and each team with a variant candidate gets a
 * picker defaulting to its best group (see defaultDecision). Only opened
 * when at least one team has a candidate; otherwise imports go straight
 * through.
 */
export function ImportReview({ rows, onConfirm, onCancel }: ImportReviewProps) {
  const t = useMessages();
  const [decisions, setDecisions] = useState<ImportDecision[]>(() => rows.map(defaultDecision));

  const importCount = rows.filter(
    (row, index) =>
      !row.error && row.duplicateOf === undefined && decisions[index].action !== "skip",
  ).length;
  const variantCount = decisions.filter((decision) => decision.action === "variant").length;

  return (
    <Modal onClose={onCancel} labelledBy="import-review-title" size="wide">
      <ModalTitle id="import-review-title">{t.importReview.title}</ModalTitle>
      <ModalDescription>{t.importReview.intro}</ModalDescription>

      <ul className="flex max-h-[60vh] flex-col divide-y divide-zinc-200 overflow-y-auto rounded-lg border border-zinc-200">
        {rows.map((row, index) => {
          const isLocked = !!row.error || row.duplicateOf !== undefined;
          const decision = decisions[index];
          const chosenCandidate =
            decision.action === "variant" ? row.candidates[decision.candidateIndex] : undefined;
          return (
            <li
              key={index}
              className={cn(
                "flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between",
                isLocked && "opacity-60",
              )}
            >
              <div className="flex min-w-0 flex-col gap-1">
                <span className="truncate text-xs font-semibold tracking-wide text-zinc-700 uppercase">
                  {row.label}
                </span>
                {row.pokemon.length > 0 && (
                  <TeamRoster pokemon={row.pokemon} speedMode="range" icons />
                )}
              </div>
              {row.error ? (
                <span className="shrink-0 text-sm text-zinc-500">
                  {t.importReview.cantImport(row.error)}
                </span>
              ) : row.duplicateOf !== undefined ? (
                <span className="shrink-0 text-sm text-zinc-500">
                  {t.importReview.alreadySaved(row.duplicateOf)}
                </span>
              ) : (
                <div className="flex w-full shrink-0 flex-col gap-1 sm:w-64">
                  <Select
                    variant="field"
                    value={decisionValue(decision)}
                    onChange={(value) => {
                      const next = [...decisions];
                      next[index] = decisionFromValue(value);
                      setDecisions(next);
                    }}
                    ariaLabel={t.importReview.whatToDo(row.label)}
                    options={[
                      ...row.candidates.map((candidate, candidateIndex) => ({
                        value: String(candidateIndex),
                        label: t.importReview.variantOf(candidate.label),
                      })),
                      { value: NEW, label: t.importReview.addAsNew },
                      { value: SKIP, label: t.importReview.dontImport },
                    ]}
                    className="px-2 py-1.5 text-zinc-700"
                  />
                  {/* The match detail sits under the picker rather than in
                      the option text, which the picker truncates. */}
                  {chosenCandidate && (
                    <span className="px-1 text-xs text-zinc-500">
                      {t.importReview.inCommon(
                        chosenCandidate.comparison.sharedPokemon,
                        chosenCandidate.comparison.sharedMegas,
                      )}
                    </span>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          onClick={() => onConfirm(decisions)}
          disabled={importCount === 0}
          className="disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t.importReview.importButton(importCount, variantCount)}
        </Button>
        <Button variant="outline" onClick={onCancel}>
          {t.common.cancel}
        </Button>
      </div>
    </Modal>
  );
}
