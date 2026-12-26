"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { useMyTeams } from "@/hooks/useMyTeams";
import { useAuth } from "@/hooks/useAuth";
import { useMessages } from "@/hooks/useLanguage";
import { useOpponentLists } from "@/hooks/useOpponentLists";
import { useOpponents } from "@/hooks/useOpponents";
import { listIdOfSource, setPlannerSource, usePlannerSource } from "@/hooks/usePlannerSource";
import { Button } from "@/components/Button";
import { ImportReview } from "@/components/ImportReview";
import { Modal, ModalActions, ModalDescription, ModalTitle } from "@/components/Modal";
import { MyTeamHeader } from "@/components/MyTeamHeader";
import { TeamBuilder } from "@/components/TeamBuilder";
import { toast } from "@/components/Toast";
import { REGULATIONS } from "@/data/regulations";
import {
  defaultDecision,
  importNeedsReview,
  type ImportDecision,
  type ImportRow,
} from "@/lib/opponentImport";
import { createTeam } from "@/lib/team";
import type { Team } from "@/types";

interface NewOpponentPageProps {
  /** ?regulation= — the one the planner is showing. */
  searchParams: Promise<{ regulation?: string }>;
}

/**
 * Adding an opponent in the Team Builder: pasted (or from a Poképaste link)
 * in Import / Export, or built by hand. Unlike your own new team
 * it's saved with a button, not as you go: only the finished team can be
 * checked for a duplicate, or offered as a variant, like a pasted one. It
 * joins the list the planner has open.
 */
export default function NewOpponentPage({ searchParams }: NewOpponentPageProps) {
  const t = useMessages();
  const router = useRouter();
  const { regulation } = use(searchParams);
  const regulationId =
    REGULATIONS.find((option) => option.id === regulation)?.id ?? REGULATIONS[0].id;
  const plannerHref = `/matchup-planner?regulation=${regulationId}`;
  const {
    activeTeams,
    activeTeamId,
    isLoading: isLoadingTeams,
    addTeam,
    editTeam,
    removeTeam,
    setActiveTeamId,
  } = useMyTeams();
  const { user, isLoading: isAuthLoading, signInWithGoogle, signOut } = useAuth();
  const source = usePlannerSource();
  const { lists, isLoading: isLoadingLists } = useOpponentLists();
  // A list deleted meanwhile (or a prep group, which this isn't for) falls back to My opponents.
  const listId = lists.find((list) => list.id === listIdOfSource(source))?.id ?? null;
  const { analyzeOpponentImport, importOpponents, isLoading } = useOpponents({ listId });
  const [draft, setDraft] = useState<Team>(() => createTeam("", "", regulationId));
  const [review, setReview] = useState<ImportRow[] | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);

  function save(rows: ImportRow[], decisions: ImportDecision[]) {
    const { importedCount } = importOpponents(rows, decisions, regulationId);
    setReview(null);
    // "Don't import" in the review: back to the draft.
    if (importedCount === 0) return;
    if (!listId && source !== "personal") setPlannerSource("personal");
    toast.success(t.opponents.builder.saved(rows[0].label));
    router.push(plannerHref);
  }

  function submit() {
    if (!draft.name.trim()) {
      toast.error(t.errors.opponentNameRequired);
      return;
    }
    const rows = analyzeOpponentImport(
      [{ label: draft.name, rawPaste: draft.rawPaste, pokepasteUrl: draft.pokepasteUrl }],
      regulationId,
    );
    const [row] = rows;
    if (row.error) toast.error(row.error);
    else if (row.duplicateOf !== undefined) toast.error(t.opponents.duplicate(row.duplicateOf));
    else if (importNeedsReview(rows)) setReview(rows);
    else save(rows, rows.map(defaultDecision));
  }

  return (
    <div className="flex flex-1 flex-col">
      <MyTeamHeader
        teams={activeTeams}
        activeTeamId={activeTeamId}
        isLoading={isLoadingTeams}
        addTeam={addTeam}
        editTeam={editTeam}
        removeTeam={removeTeam}
        setActiveTeamId={setActiveTeamId}
        currentPage="matchup-planner"
        selectedRegulationId={regulationId}
        authUser={user}
        isAuthLoading={isAuthLoading}
        onSignIn={signInWithGoogle}
        onSignOut={signOut}
      />

      <div className="flex w-full flex-col gap-4 px-3 py-4 sm:p-6">
        <TeamBuilder
          team={draft}
          heading={t.opponents.builder.title}
          onChange={(updater) => setDraft(updater)}
          opponent={{
            backHref: plannerHref,
            onBack: draft.pokemon.length > 0 ? () => setIsLeaving(true) : undefined,
            defaultName: "",
            isPaused: isLeaving || review !== null,
            action: (
              <Button
                onClick={submit}
                // The duplicate check needs your opponents.
                disabled={draft.pokemon.length === 0 || isLoading || isLoadingLists}
                className="px-3 py-1"
              >
                {t.opponents.add}
              </Button>
            ),
          }}
        />
      </div>

      {review && (
        <ImportReview
          rows={review}
          onConfirm={(decisions) => save(review, decisions)}
          onCancel={() => setReview(null)}
        />
      )}
      {isLeaving && (
        <Modal onClose={() => setIsLeaving(false)} labelledBy="discard-opponent-title">
          <ModalTitle id="discard-opponent-title">{t.opponents.builder.discardTitle}</ModalTitle>
          <ModalDescription>{t.opponents.builder.discardBody}</ModalDescription>
          <ModalActions>
            <Button variant="danger" onClick={() => router.push(plannerHref)}>
              {t.opponents.builder.discard}
            </Button>
            <Button variant="outline" onClick={() => setIsLeaving(false)}>
              {t.opponents.builder.keepEditing}
            </Button>
          </ModalActions>
        </Modal>
      )}
    </div>
  );
}
