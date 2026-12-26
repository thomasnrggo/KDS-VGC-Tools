"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMyTeams } from "@/hooks/useMyTeams";
import { useTournaments } from "@/hooks/useTournaments";
import { useOpponents } from "@/hooks/useOpponents";
import { useGroups } from "@/hooks/useGroups";
import { useAllGroupOpponents } from "@/hooks/useAllGroupOpponents";
import { useAuth } from "@/hooks/useAuth";
import { useFeatureFlags } from "@/hooks/useFeatureFlags";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { useStaffPreview } from "@/hooks/useStaffPreview";
import { useLanguageSettings, useMessages, usePokemonText } from "@/hooks/useLanguage";
import { MyTeamHeader } from "@/components/MyTeamHeader";
import { PokemonReportCard } from "@/components/PokemonReportCard";
import { SuggestedCombinations } from "@/components/SuggestedCombinations";
import { TeamCombinationCard } from "@/components/TeamCombinationCard";
import { TeamCoverage } from "@/components/TeamCoverage";
import { TeamThreats } from "@/components/TeamThreats";
import { TeamSpeedTiers } from "@/components/TeamSpeedTiers";
import { PokemonSprite } from "@/components/PokemonSprite";
import { RichTextEditor } from "@/components/RichTextEditor";
import { TeamCalcsByKo, type CalcClearTarget } from "@/components/TeamCalcs";
import { TeamMatchupsList } from "@/components/TeamMatchups";
import { ShareDialog } from "@/components/TeamPost";
import { CollabDialog, CollabTeamMatchups, TeamActivityList } from "@/components/CollabTeam";
import { MemberAvatar } from "@/components/PrepGroups";
import { toast } from "@/components/Toast";
import {
  collabTeamMatchups,
  endCollabTeam,
  leaveCollabTeam,
  makeTeamCollaborative,
  removeCollabMember,
} from "@/lib/collabTeamFlows";
import { isEditableTarget } from "@/lib/isEditableTarget";
import { timeAgo } from "@/lib/timeAgo";
import { RowActionsMenu } from "@/components/RowActionsMenu";
import { Icon } from "@/components/Icon";
import { IconName } from "@/enums";
import { createEmptyCombination, TEAM_REPORT_PREP_ENABLED } from "@/constants";
import { computeTeamUsageStats } from "@/lib/tournament";
import { isTeamArchived } from "@/lib/team";
import { calcMatchesSearch } from "@/lib/teamCalcs";
import { parseSearchTerms } from "@/lib/pokemonMatchesQuery";
import { SearchField } from "@/components/SearchField";
import { Modal, ModalActions, ModalDescription, ModalTitle } from "@/components/Modal";
import { REGULATIONS } from "@/data/regulations";
import type { TeamCalc, TeamCombination } from "@/types";
import { cn } from "@/lib/utils";
import { addPasteToOpponents, copyTeamExport } from "@/lib/teamExport";
import { formatTeamPaste } from "@/lib/formatPokemonPaste";
import { importSharedMatchups, opponentsToShare, sharesSection } from "@/lib/sharedTeam";
import { reconcileSharedMatchups } from "@/lib/storage/db";
import { TeamArchetype } from "@/components/TeamArchetype";
import { TeamMetaMatchups } from "@/components/TeamMetaMatchups";
import { TeamVersions } from "@/components/TeamVersions";
import { TeamWatchouts } from "@/components/TeamWatchouts";
import { combinationRecord } from "@/lib/combinationInsights";
import { useCollapsedCombinations } from "@/hooks/useCollapsedCombinations";
import { hasRichText } from "@/lib/richText";
import { teamKey } from "@/lib/teamWatchouts";
import { removePokemonEverywhere, restorePokemonEverywhere } from "@/lib/removeTeamPokemon";
import { teamWithoutSlot } from "@/lib/rosterSlots";
import { TeamListPdfDialog } from "@/components/TeamListPdf";
import {
  Button,
  IconButton,
  TextAction,
  TogglePill,
  iconButtonVariants,
} from "@/components/Button";
import { LoadingState } from "@/components/LoadingState";
import { myTeamsHref } from "@/lib/myTeamFolders";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";

interface TeamReportPageProps {
  params: Promise<{ teamId: string }>;
  /** `?tab=` opens that tab — the matchup page links back with `?tab=matchups`. */
  searchParams: Promise<{ tab?: string }>;
}

type ReportTab =
  | "report"
  | "strategy"
  | "coverage"
  | "threats"
  | "meta"
  | "speed"
  | "calcs"
  | "matchups"
  | "stats";

const ALL_TABS: ReportTab[] = [
  "report",
  "strategy",
  "coverage",
  "threats",
  "meta",
  "speed",
  "calcs",
  "matchups",
  "stats",
];
// Matchups is on hold — see TEAM_REPORT_PREP_ENABLED.
const TABS = TEAM_REPORT_PREP_ENABLED ? ALL_TABS : ALL_TABS.filter((tab) => tab !== "matchups");

/**
 * The tabs grouped into a few top-level sections, so the row doesn't grow with
 * every new view: Analysis is the calc views of your own team, Meta your team
 * against the real metagame. A group with more than one tab shows them as
 * sub-tabs. `?tab=` still names the tab itself, so old links keep working.
 */
type TabGroup = "report" | "strategy" | "analysis" | "meta" | "matchups";
const TAB_GROUPS: { id: TabGroup; tabs: ReportTab[] }[] = [
  { id: "report", tabs: ["report"] },
  { id: "strategy", tabs: ["strategy"] },
  { id: "analysis", tabs: ["coverage", "threats", "speed", "calcs"] },
  { id: "meta", tabs: ["meta", "stats"] },
  { id: "matchups", tabs: ["matchups"] },
];

function isReportTab(value: string | undefined): value is ReportTab {
  return TABS.some((tab) => tab === value);
}

export default function TeamReportPage({ params, searchParams }: TeamReportPageProps) {
  const { teamId } = use(params);
  const { tab: initialTab } = use(searchParams);
  const t = useMessages();
  const pokemonText = usePokemonText();
  const {
    teams,
    activeTeams,
    activeTeamId,
    isLoading: isPersonalLoading,
    isCollabLoading,
    addTeam,
    editTeam,
    removeTeam,
    setActiveTeamId,
    updateTeam,
    archiveTeam,
    unarchiveTeam,
    duplicateTeam,
    addTeamCopy,
    dropPersonalCopy,
    restorePersonalTeam,
    boxes,
  } = useMyTeams();
  const router = useRouter();
  // A box has no Team Report — it opens in the Team Builder.
  const isBoxId = boxes.some((box) => box.id === teamId);
  useEffect(() => {
    if (isBoxId) router.replace(`/teams/${teamId}/edit`);
  }, [isBoxId, router, teamId]);
  const { tournaments } = useTournaments();
  const personal = useOpponents();
  // The Matchups tab lists your prep from your own opponents and every prep group's.
  const groupsApi = useGroups();
  const groupOpponents = useAllGroupOpponents(groupsApi.groups);
  const matchupLists = [
    { source: { kind: "mine" as const }, opponents: personal.opponents },
    ...groupOpponents.lists.map(({ group, opponents }) => ({
      source: { kind: "group" as const, id: group.id, name: group.name },
      opponents,
    })),
  ];
  const { user, isLoading: isAuthLoading, signInWithGoogle, signOut } = useAuth();
  // The roster's "Edit Pokémon" link into the Team Builder.
  // Until sign-in resolves, whether there are groups to read isn't known yet.
  const isMatchupsLoading =
    isAuthLoading || personal.isLoading || groupsApi.isLoading || groupOpponents.isLoading;

  const team = teams.find((t) => t.id === teamId) ?? null;
  // Not found among your own teams yet: it may be a collaborative one, still arriving.
  const isLoading = isPersonalLoading || (!team && isCollabLoading);
  const { appLanguage } = useLanguageSettings();

  // Collaboration (docs/collaborative-teams.md): a collaborative team's group
  // (members, invite link), and the matchups making one can bring along.
  const [isCollaborating, setIsCollaborating] = useState(false);
  const [isActivityOpen, setIsActivityOpen] = useState(false);
  const collabGroup = team?.collab
    ? (groupsApi.groups.find((group) => group.id === team.collab?.groupId) ?? null)
    : null;
  const collabMembers = collabGroup
    ? collabGroup.memberUids.flatMap((uid) =>
        collabGroup.members[uid] ? [{ uid, member: collabGroup.members[uid] }] : [],
      )
    : [];
  const matchupsToBring =
    team && !team.collab
      ? opponentsToShare(team, [{ source: { kind: "mine" }, opponents: personal.opponents }])
      : [];
  const me = user && {
    uid: user.uid,
    name: user.displayName ?? user.email ?? "?",
    photoURL: user.photoURL ?? undefined,
  };

  async function makeCollaborative(bringMatchups: boolean) {
    if (!team || !me) return;
    await makeTeamCollaborative({
      team,
      owner: me,
      matchups: bringMatchups ? matchupsToBring : [],
    });
    dropPersonalCopy(team.id);
  }

  /** Brings a collaborative team's matchups into your opponents, filed under `ownTeamId`. */
  async function bringMatchupsHome(ownTeamId: string, replacePlans: boolean) {
    if (!team?.collab) return;
    const matchups = await collabTeamMatchups(team.collab.groupId, team.id);
    const { added, updated } = importSharedMatchups({
      matchups,
      teamId: ownTeamId,
      myOpponents: personal.opponents,
      replacePlans,
    });
    if (added.length + updated.length > 0) personal.addOpponents([...added, ...updated]);
  }

  /** Duplicate (the ⋯): a copy without the share link or collaboration (duplicateTeam), opened. */
  function duplicateAndOpen() {
    if (!team) return;
    const copy = duplicateTeam(team.id);
    if (!copy) return;
    toast.success(t.myTeams.duplicated(copy.name));
    router.push(`/teams/${copy.id}`);
  }

  async function keepCopy() {
    if (!team) return;
    const copy = duplicateTeam(team.id);
    if (!copy) return;
    await bringMatchupsHome(copy.id, false);
    toast.success(t.collab.keptCopy(copy.name));
  }

  async function stopCollaborating() {
    if (!team?.collab) return;
    // Yours again first — nothing is lost if ending it then fails.
    await bringMatchupsHome(team.id, true);
    restorePersonalTeam(team);
    await endCollabTeam(team.id, team.collab.groupId);
    setIsCollaborating(false);
  }

  async function leaveTeam() {
    if (!collabGroup || !team || !me) return;
    // Leave the page first, so it never flashes "team not found".
    router.replace(myTeamsHref());
    await leaveCollabTeam(team.id, collabGroup.id, me);
  }

  async function removeMember(uid: string) {
    if (!collabGroup || !team || !me) return;
    const member = collabGroup.members[uid];
    await removeCollabMember(team.id, collabGroup.id, { uid, name: member?.name ?? "?" }, me);
  }
  // What the shared report's matchups should be (docs/full-share.md) — once every list has loaded.
  const matchupOpponents = team && !isMatchupsLoading ? opponentsToShare(team, matchupLists) : null;
  // Each visit re-checks them once: every opponent edit updates them as it's
  // saved, but an opponent removed by a prep group teammate, or edited before
  // matchups were shared, is only caught here.
  const reconciledRef = useRef<string | null>(null);
  const sharesMatchups = sharesSection(team?.share, "matchups");
  useEffect(() => {
    if (!team || !matchupOpponents || !sharesMatchups || reconciledRef.current === team.id) return;
    reconciledRef.current = team.id;
    reconcileSharedMatchups(team, matchupOpponents).catch((error) =>
      console.error("[share] matchups reconcile failed:", error),
    );
  }, [team, matchupOpponents, sharesMatchups]);
  // No regulation selector on this page (it's one specific team's own
  // report) — default the header switcher to whichever regulation this
  // team itself is tagged for, so it at least includes this team.
  const selectedRegulationId = team?.regulationIds[0] ?? REGULATIONS[0]?.id ?? "";
  const speedRegulation = REGULATIONS.find(
    (regulation) => regulation.id === team?.regulationIds[0],
  );
  const usageStats = team ? computeTeamUsageStats(tournaments, team) : [];
  const [isSharing, setIsSharing] = useState(false);
  const [isConfirmingRemove, setIsConfirmingRemove] = useState(false);
  /** The Overview card whose Pokémon is being removed (asked first, like the Team Builder). */
  const [removingSlot, setRemovingSlot] = useState<number | null>(null);
  const [isVersionsOpen, setIsVersionsOpen] = useState(false);
  const [isTeamListOpen, setIsTeamListOpen] = useState(false);
  // Strategy tab below lg: which of its two sections the chips show.
  const [strategySection, setStrategySection] = useState<"combinations" | "notes">("combinations");
  // The free-text notes are gone — the Auto-detected watch-outs replace them —
  // but a team that has some keeps its editor, so nothing written is lost.
  // Latched for the visit, so clearing the text doesn't pull the editor away
  // mid-edit.
  const { collapsed: collapsedCombinations, setCollapsed: setCollapsedCombinations } =
    useCollapsedCombinations();
  const allCombinationsCollapsed =
    !!team?.combinations?.length &&
    team.combinations.every((entry) => collapsedCombinations.includes(entry.id));
  const [hasOldNotes, setHasOldNotes] = useState(false);
  if (!hasOldNotes && hasRichText(team?.notes)) setHasOldNotes(true);
  // Phones: the sections' bottom sheet.
  const shareLabel = team?.share ? t.teamPage.sharedLabel(team.share.sheet) : t.teamPage.share;
  // Calcs tab: narrows every Pokémon's calcs to the ones against the searched Pokémon.
  const [calcQuery, setCalcQuery] = useState("");
  // Calcs tab: the saved calcs being cleared — a Pokémon's, the team's changed ones, or all.
  const [clearingCalcs, setClearingCalcs] = useState<{
    ids: string[];
    target: CalcClearTarget;
  } | null>(null);
  // Calcs tab: the meta calcs beside the saved ones.
  const [showMetaCalcs, setShowMetaCalcs] = useState(true);
  const [showSavedCalcs, setShowSavedCalcs] = useState(true);
  const calcSearchTerms = parseSearchTerms(calcQuery);
  const matchesCalcSearch = (calc: TeamCalc) =>
    calcSearchTerms.length === 0 || calcMatchesSearch(calc, calcSearchTerms, pokemonText.species);
  const [selectedTab, setActiveTab] = useState<ReportTab>(
    isReportTab(initialTab) ? initialTab : "report",
  );
  // The Threats tab is a preview: behind its flag, always there for the admin.
  const { flags } = useFeatureFlags();
  const { isStaff } = useIsAdmin();
  // Meta matchups is part of the archetype preview (docs/archetypes.md).
  const visibleTabs = TABS.filter(
    (tab) =>
      (tab !== "threats" || flags.teamThreats || isStaff) &&
      (tab !== "meta" || flags.teamArchetype || isStaff),
  );
  // A tab from the URL that isn't shown (yet — the flags and admin load after) opens the report.
  const activeTab = visibleTabs.includes(selectedTab) ? selectedTab : "report";
  // A preview tab only staff can see (its flag off): the header's "in development" banner.
  useStaffPreview(
    (activeTab === "threats" && !flags.teamThreats) ||
      (activeTab === "meta" && !flags.teamArchetype),
  );
  const visibleGroups = TAB_GROUPS.map((group) => ({
    ...group,
    tabs: group.tabs.filter((tab) => visibleTabs.includes(tab)),
  })).filter((group) => group.tabs.length > 0);
  const activeGroup =
    visibleGroups.find((group) => group.tabs.includes(activeTab)) ?? visibleGroups[0];
  // The tab last open in each group, so going back to a group reopens it.
  const [lastInGroup, setLastInGroup] = useState<Partial<Record<TabGroup, ReportTab>>>({});

  function selectGroup(id: TabGroup) {
    const group = visibleGroups.find((candidate) => candidate.id === id);
    if (!group) return;
    const last = lastInGroup[id];
    selectTab(last && group.tabs.includes(last) ? last : group.tabs[0]);
  }

  function selectTab(tab: ReportTab) {
    setActiveTab(tab);
    const group = TAB_GROUPS.find((candidate) => candidate.tabs.includes(tab));
    if (group) setLastInGroup((current) => ({ ...current, [group.id]: tab }));
    // Keep the tab in the URL so Back from a matchup page (or a reload)
    // returns to it. The native History API is synced with Next's router.
    const url = new URL(window.location.href);
    if (tab === "report") url.searchParams.delete("tab");
    else url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url);
  }

  // ← / → switch sections (the tab row), unless the key belongs to a field,
  // a menu or an open dialog.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.shiftKey || isEditableTarget(event.target)) return;
      if (
        event.target instanceof Element &&
        event.target.closest('[role="slider"], [role="listbox"], [role="menu"], [role="dialog"]')
      ) {
        return;
      }
      if (document.querySelector('[aria-modal="true"], [role="dialog"][data-state="open"]')) return;
      const at = visibleGroups.indexOf(activeGroup);
      const next = visibleGroups[at + (event.key === "ArrowLeft" ? -1 : 1)];
      if (!next) return;
      event.preventDefault();
      selectGroup(next.id);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  });

  function addCombination() {
    updateTeam(teamId, (t) => ({
      ...t,
      combinations: [...(t.combinations ?? []), createEmptyCombination()],
    }));
  }

  function updateCombination(
    combinationId: string,
    updater: (combination: TeamCombination) => TeamCombination,
  ) {
    updateTeam(teamId, (t) => ({
      ...t,
      combinations: (t.combinations ?? []).map((c) => (c.id === combinationId ? updater(c) : c)),
    }));
  }

  function moveCombination(combinationId: string, direction: -1 | 1) {
    updateTeam(teamId, (t) => {
      const combinations = [...(t.combinations ?? [])];
      const from = combinations.findIndex((c) => c.id === combinationId);
      const to = from + direction;
      if (from === -1 || to < 0 || to >= combinations.length) return t;
      [combinations[from], combinations[to]] = [combinations[to], combinations[from]];
      return { ...t, combinations };
    });
  }

  function removeCombination(combinationId: string) {
    updateTeam(teamId, (t) => ({
      ...t,
      combinations: (t.combinations ?? []).filter((c) => c.id !== combinationId),
    }));
  }

  return (
    <div className="flex flex-1 flex-col">
      <MyTeamHeader
        teams={activeTeams}
        activeTeamId={activeTeamId}
        isLoading={isLoading}
        addTeam={addTeam}
        editTeam={editTeam}
        removeTeam={removeTeam}
        setActiveTeamId={setActiveTeamId}
        currentPage="teams"
        selectedRegulationId={selectedRegulationId}
        authUser={user}
        isAuthLoading={isAuthLoading}
        onSignIn={signInWithGoogle}
        onSignOut={signOut}
      />

      {isLoading ? (
        <LoadingState />
      ) : !team ? (
        <div className="flex flex-col items-center gap-3 p-14 text-center">
          <p className="text-lg font-semibold text-zinc-900">{t.teamPage.notFound}</p>
          <p className="text-sm text-zinc-600">{t.teamPage.notFoundBody}</p>
          <Link href={myTeamsHref()} className="text-sm font-medium text-zinc-600 hover:underline">
            {t.teamPage.backToMyTeams}
          </Link>
        </div>
      ) : (
        <div className="w-full px-3 py-4 sm:p-6">
          <div className="flex flex-col gap-6">
            {/* "< My Teams / team" (the team's name is the page's h1). */}
            <nav
              aria-label={t.teamPage.breadcrumb}
              className="flex min-w-0 items-center gap-1 text-sm"
            >
              <Link
                href={myTeamsHref()}
                className="flex shrink-0 items-center gap-1 rounded-full py-1 pr-1 font-medium text-zinc-500 hover:text-zinc-800"
              >
                <Icon name={IconName.ExpandMore} size={18} className="rotate-90" />
                {t.nav.myTeams}
              </Link>
              <span aria-hidden="true" className="text-zinc-400">
                /
              </span>
              <h1 aria-current="page" className="truncate font-semibold text-zinc-900">
                {team.name}
              </h1>
            </nav>
            {/* The sections as underline tabs (pills are for actions and filters) with the
              team's Collaborate and Share beside them, pinned below the site header as you
              scroll. A few groups, scrolling sideways on a phone rather than wrapping. */}
            <div className="sticky top-[var(--site-header-height,0px)] z-20 -mx-3 -mt-4 flex items-end gap-3 border-b border-zinc-200 bg-zinc-50 px-3 pt-2 sm:-mx-6 sm:px-6">
              <div
                role="tablist"
                aria-label={t.teamPage.sections}
                className="-mb-px flex min-w-0 flex-1 [scrollbar-width:none] gap-1 overflow-x-auto overflow-y-hidden sm:gap-4 [&::-webkit-scrollbar]:hidden"
              >
                {visibleGroups.map((group) => {
                  const isActive = activeGroup.id === group.id;
                  return (
                    <button
                      key={group.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => selectGroup(group.id)}
                      className={cn(
                        "shrink-0 border-b-2 px-2 pt-1 pb-2 text-sm font-medium whitespace-nowrap transition-colors sm:px-0.5",
                        isActive
                          ? "border-zinc-900 text-zinc-900"
                          : "border-transparent text-zinc-500 hover:border-zinc-300 hover:text-zinc-800",
                      )}
                    >
                      {t.teamPage.tabGroups[group.id]}
                    </button>
                  );
                })}
              </div>
              <div className="flex shrink-0 items-center gap-1.5 pb-1.5">
                {team.collab && (
                  <button
                    type="button"
                    onClick={() => setIsActivityOpen((open) => !open)}
                    aria-label={t.activity.open}
                    aria-pressed={isActivityOpen}
                    title={t.activity.open}
                    className={cn(
                      iconButtonVariants({ variant: "round" }),
                      isActivityOpen && "bg-chrome-600 text-white hover:bg-chrome-700",
                    )}
                  >
                    <Icon name={IconName.History} size={16} />
                  </button>
                )}
                {/* Collaborators: your own team opens "make collaborative"; a
                  collaborative one shows its members' faces. */}
                <button
                  type="button"
                  onClick={() => setIsCollaborating(true)}
                  aria-label={
                    team.collab ? t.collab.sharedWith(collabMembers.length) : t.collab.collaborate
                  }
                  title={
                    team.collab ? t.collab.sharedWith(collabMembers.length) : t.collab.collaborate
                  }
                  className={
                    team.collab && collabMembers.length > 0
                      ? "flex -space-x-2 rounded-full"
                      : iconButtonVariants({ variant: "round" })
                  }
                >
                  {team.collab && collabMembers.length > 0 ? (
                    collabMembers
                      .slice(0, 3)
                      .map(({ uid, member }) => <MemberAvatar key={uid} member={member} />)
                  ) : (
                    <Icon name={IconName.Group} size={16} />
                  )}
                </button>
                {/* A collaborative team can't be shared yet. A dot marks a shared
                  report — the owner's only sign of it. */}
                {!team.collab && (
                  <button
                    type="button"
                    onClick={() => setIsSharing(true)}
                    aria-label={shareLabel}
                    title={shareLabel}
                    className={cn(iconButtonVariants({ variant: "round" }), "relative")}
                  >
                    <Icon name={IconName.Share} size={16} />
                    {team.share && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-zinc-50 bg-green-600"
                      />
                    )}
                  </button>
                )}
                {/* Phones, outside the Overview: Archive and Remove (a collaborative team's are
                  in Collaborate). On the Overview they're in the actions' ⋯, so there's one ⋯. */}
                <div
                  className={cn("md:hidden", (team.collab || activeTab === "report") && "hidden")}
                >
                  <RowActionsMenu
                    label={t.myTeams.teamOptions(team.name)}
                    triggerClassName={iconButtonVariants({ variant: "round" })}
                    onRemove={() => setIsConfirmingRemove(true)}
                    removeLabel={t.myTeams.removeTeam}
                    middleAction={
                      isTeamArchived(team)
                        ? {
                            label: t.myTeams.unarchive,
                            icon: IconName.Unarchive,
                            onClick: () => unarchiveTeam(team.id),
                          }
                        : {
                            label: t.myTeams.archive,
                            icon: IconName.Archive,
                            onClick: () => archiveTeam(team.id),
                          }
                    }
                  />
                </div>
              </div>
            </div>

            {isConfirmingRemove && (
              <Modal
                onClose={() => setIsConfirmingRemove(false)}
                labelledBy="confirm-remove-team-title"
              >
                <ModalTitle id="confirm-remove-team-title" className="mb-2">
                  {t.myTeams.confirmRemoveTitle(team.name)}
                </ModalTitle>
                <ModalDescription>{t.myTeams.confirmRemoveBody}</ModalDescription>
                <div className="flex gap-2">
                  <Button
                    variant="danger"
                    onClick={() => {
                      // Leave first, so this page never flashes "team not found".
                      router.replace(myTeamsHref());
                      removeTeam(team.id);
                    }}
                  >
                    {t.myTeams.removeTeam}
                  </Button>
                  <Button variant="outline" onClick={() => setIsConfirmingRemove(false)}>
                    {t.common.cancel}
                  </Button>
                </div>
              </Modal>
            )}

            {/* A group's own views (Analysis: Coverage · Threats · Speed · Calcs) as sub-tabs. */}
            {activeGroup.tabs.length > 1 && (
              <div
                role="tablist"
                aria-label={t.teamPage.subsections(t.teamPage.tabGroups[activeGroup.id])}
                className="-mt-3 flex flex-wrap items-center gap-1.5"
              >
                {activeGroup.tabs.map((tab) => (
                  <TogglePill
                    key={tab}
                    role="tab"
                    aria-selected={activeTab === tab}
                    active={activeTab === tab}
                    onClick={() => selectTab(tab)}
                    className="px-3 py-1 text-sm"
                  >
                    {t.teamPage.tabs[tab]}
                  </TogglePill>
                ))}
                {/* The tab's own search, at the end of the row. */}
                {activeTab === "calcs" && (
                  <SearchField
                    query={calcQuery}
                    onQueryChange={setCalcQuery}
                    placeholder={t.pokemonCard.searchCalcsPlaceholder}
                    ariaLabel={t.pokemonCard.searchCalcs}
                    className="ml-auto w-full min-w-0 sm:w-80"
                  />
                )}
              </div>
            )}

            {/* Left: the team's archetype (a preview, Overview only) and who's editing it (a
                collaborative team, every tab). Right: the team's actions, on the Overview only —
                Edit opens the Team Builder. */}
            {(team.collab || activeTab === "report") && (
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {activeTab === "report" && (flags.teamArchetype || isStaff) && (
                    <TeamArchetype pokemon={team.pokemon} regulationId={team.regulationIds[0]} />
                  )}
                  {team.collab && (
                    <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                      <Icon name={IconName.Group} size={14} />
                      {t.collab.collaborativeBadge}
                      {team.collab.updatedBy && (
                        <>
                          {" · "}
                          {t.collab.editedBy(
                            team.collab.updatedBy.name,
                            timeAgo(team.updatedAt, appLanguage),
                          )}
                        </>
                      )}
                    </p>
                  )}
                </div>
                {activeTab === "report" && (
                  // Copy team, the everyday action, as the one button; the rest in a ⋯.
                  // Edit team stays there even though each card opens its Pokémon: it's
                  // the way to the whole team (name, paste).
                  <div className="flex items-center gap-2">
                    <Button
                      onClick={() => copyTeamExport(team.pokemon, "closed")}
                      title={t.teamPage.copyTeamHint}
                      className="flex items-center justify-center gap-2 px-4 py-1.5 text-sm"
                    >
                      <Icon name={IconName.ContentCopy} size={18} />
                      {t.teamPage.copyTeam}
                    </Button>
                    <RowActionsMenu
                      label={t.myTeams.teamOptions(team.name)}
                      extraActions={[
                        {
                          label: t.myTeams.duplicate,
                          icon: IconName.ContentCopy,
                          onClick: duplicateAndOpen,
                        },
                        {
                          label: t.versions.menu,
                          icon: IconName.History,
                          onClick: () => setIsVersionsOpen(true),
                        },
                        {
                          label: t.teamPage.addToOpponents,
                          icon: IconName.PersonAdd,
                          onClick: () =>
                            addPasteToOpponents({
                              name: team.name,
                              paste: team.rawPaste,
                              regulationId: selectedRegulationId,
                              pokepasteUrl: team.pokepasteUrl,
                              opponents: personal.opponents,
                              addOpponents: personal.addOpponents,
                            }),
                        },
                        {
                          label: t.teamList.button,
                          icon: IconName.Download,
                          onClick: () => setIsTeamListOpen(true),
                        },
                        // A collaborative team is archived, left or stopped from Collaborate.
                        ...(team.collab
                          ? []
                          : [
                              isTeamArchived(team)
                                ? {
                                    label: t.myTeams.unarchive,
                                    icon: IconName.Unarchive,
                                    onClick: () => unarchiveTeam(team.id),
                                  }
                                : {
                                    label: t.myTeams.archive,
                                    icon: IconName.Archive,
                                    onClick: () => archiveTeam(team.id),
                                  },
                            ]),
                      ]}
                      onRemove={team.collab ? undefined : () => setIsConfirmingRemove(true)}
                      removeLabel={t.myTeams.removeTeam}
                      triggerClassName={iconButtonVariants({ variant: "round" })}
                    />
                  </div>
                )}
              </div>
            )}

            {isVersionsOpen && (
              <TeamVersions
                team={team}
                onUpdate={(updater) => updateTeam(teamId, updater)}
                onCopy={(copyOf, name) => {
                  const copy = addTeamCopy(copyOf, name);
                  toast.success(t.myTeams.duplicated(copy.name));
                  router.push(`/teams/${copy.id}`);
                }}
                onRemap={(map) =>
                  restorePokemonEverywhere(
                    teamId,
                    map,
                    user?.uid ?? null,
                    team.collab && user
                      ? {
                          team: team.collab,
                          by: { uid: user.uid, name: user.displayName ?? user.email ?? "?" },
                        }
                      : undefined,
                  ).catch((error) => {
                    console.error("[versions] updating picks after a restore failed:", error);
                    toast.error(t.teamBuilder.removeSyncFailed);
                  })
                }
                createdBy={
                  team.collab ? (user?.displayName ?? user?.email ?? undefined) : undefined
                }
                onClose={() => setIsVersionsOpen(false)}
              />
            )}

            {isTeamListOpen && (
              <TeamListPdfDialog
                teamId={team.id}
                teamName={team.name}
                pokemon={team.pokemon}
                onClose={() => setIsTeamListOpen(false)}
              />
            )}

            {isCollaborating && (
              <CollabDialog
                team={team}
                group={collabGroup}
                uid={user?.uid ?? null}
                onSignIn={signInWithGoogle}
                matchupCount={matchupsToBring.length}
                onMake={makeCollaborative}
                onKeepCopy={keepCopy}
                onLeave={leaveTeam}
                onStop={stopCollaborating}
                onRemoveMember={removeMember}
                onClose={() => setIsCollaborating(false)}
              />
            )}

            {removingSlot !== null && team.pokemon[removingSlot] && (
              <Modal onClose={() => setRemovingSlot(null)} labelledBy="remove-pokemon-title">
                <ModalTitle id="remove-pokemon-title">
                  {t.teamBuilder.confirmRemoveTitle(
                    pokemonText.species(team.pokemon[removingSlot].species),
                  )}
                </ModalTitle>
                <ModalDescription>{t.teamBuilder.confirmRemoveBody}</ModalDescription>
                <ModalActions>
                  <Button
                    variant="danger"
                    onClick={() => {
                      const slot = removingSlot;
                      const name = pokemonText.species(team.pokemon[slot].species);
                      setRemovingSlot(null);
                      // Like the Team Builder's remove: the team, then every plan,
                      // combination and logged game that picks from it.
                      updateTeam(teamId, (current) => teamWithoutSlot(current, slot));
                      const collab =
                        team.collab && user
                          ? {
                              team: team.collab,
                              by: { uid: user.uid, name: user.displayName ?? user.email ?? "?" },
                            }
                          : undefined;
                      removePokemonEverywhere(teamId, slot, user?.uid ?? null, collab).catch(
                        (error) => {
                          console.error(
                            "[team page] updating picks after a removal failed:",
                            error,
                          );
                          toast.error(t.teamBuilder.removeSyncFailed);
                        },
                      );
                      toast.success(t.teamBuilder.removed(name));
                    }}
                  >
                    {t.common.remove}
                  </Button>
                  <Button variant="outline" onClick={() => setRemovingSlot(null)}>
                    {t.common.cancel}
                  </Button>
                </ModalActions>
              </Modal>
            )}

            {isSharing && (
              <ShareDialog
                team={team}
                matchupOpponents={matchupOpponents}
                onUpdate={(updater) => updateTeam(teamId, updater)}
                isSignedIn={!!user}
                onSignIn={signInWithGoogle}
                onClose={() => setIsSharing(false)}
              />
            )}

            {isTeamArchived(team) && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3">
                <span className="flex items-center gap-2 text-sm text-zinc-700">
                  <Icon name={IconName.Archive} size={18} className="shrink-0 text-zinc-500" />
                  {t.teamPage.archivedNotice}
                </span>
                <button
                  type="button"
                  onClick={() => unarchiveTeam(team.id)}
                  className="shrink-0 rounded-full border border-zinc-300 px-4 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
                >
                  {t.teamPage.unarchive}
                </button>
              </div>
            )}

            {/* Six compact cards in a row on desktop. Per-Pokémon notes
              (Team.pokemonNotes) are no longer shown here, but stay saved. So do the
              old post's creator, links and overview, no longer shown either. */}
            {/* Each card opens that Pokémon in the Team Builder (it's your team, or
                one you collaborate on). */}
            {activeTab === "report" && (
              <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
                {team.pokemon.map((mon, index) => (
                  <PokemonReportCard
                    key={`${mon.species}-${index}`}
                    pokemon={mon}
                    href={`/teams/${teamId}/edit?slot=${index}`}
                    onRemove={() => setRemovingSlot(index)}
                  />
                ))}
                {/* Under six: a dashed "+" card, like the Team Builder's "+" tile, which
                    opens the builder on that tile (?slot= past the last Pokémon). */}
                {team.pokemon.length < 6 && (
                  <Link
                    href={`/teams/${teamId}/edit?slot=${team.pokemon.length}`}
                    aria-label={t.teamBuilder.addPokemon}
                    title={t.teamBuilder.addPokemon}
                    className="flex min-h-14 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-zinc-300 text-zinc-500 transition-colors hover:border-zinc-500 hover:text-zinc-700 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none sm:min-h-64"
                  >
                    <Icon name={IconName.Add} size={28} />
                    <span className="text-sm font-medium">{t.teamBuilder.addPokemon}</span>
                  </Link>
                )}
              </div>
            )}

            {/* Two columns on desktop: the lead/back combinations, and one
              "Weaknesses & watch-outs" area. Narrower, where they'd stack, chips switch
              between them instead. (Team.weaknesses is no longer shown — its text stays
              saved.) */}
            {activeTab === "strategy" && (
              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                <div className="flex flex-wrap gap-1.5 lg:hidden">
                  <TogglePill
                    active={strategySection === "combinations"}
                    onClick={() => setStrategySection("combinations")}
                    className="px-3.5 py-1.5 text-sm"
                  >
                    {t.teamPage.combinations}
                  </TogglePill>
                  <TogglePill
                    active={strategySection === "notes"}
                    onClick={() => setStrategySection("notes")}
                    className="px-3.5 py-1.5 text-sm"
                  >
                    {t.teamPage.notes}
                  </TogglePill>
                </div>
                {/* Laid out like the matchup page's plans: a card per combination, arrows to reorder. */}
                <section
                  aria-label={t.teamPage.combinations}
                  className={cn(
                    "flex-col gap-3 lg:flex",
                    strategySection === "combinations" ? "flex" : "hidden",
                  )}
                >
                  <div className="flex items-center justify-between gap-2 lg:h-8">
                    <h2 className="hidden text-xs font-semibold tracking-wide text-zinc-500 uppercase lg:block">
                      {t.teamPage.combinations}
                    </h2>
                    {/* Collapse all (notes hidden, picks in a row) — or expand all once they all are. */}
                    {(team.combinations ?? []).length > 1 && (
                      <TextAction
                        className="ml-auto text-xs"
                        onClick={() => {
                          const ids = (team.combinations ?? []).map((entry) => entry.id);
                          setCollapsedCombinations(ids, !allCombinationsCollapsed);
                        }}
                      >
                        {allCombinationsCollapsed
                          ? t.combination.expandAll
                          : t.combination.collapseAll}
                      </TextAction>
                    )}
                  </div>
                  {/* Suggested combinations from the metagame (rules, not AI): hidden —
                      even from staff — until it's revisited; only its flag shows it. */}
                  {flags.suggestedCombinations && (
                    <SuggestedCombinations
                      pokemon={team.pokemon}
                      regulationId={team.regulationIds[0]}
                      saved={team.combinations ?? []}
                      isPreview={!flags.suggestedCombinations}
                      onAdd={(combination) =>
                        updateTeam(teamId, (current) => ({
                          ...current,
                          combinations: [...(current.combinations ?? []), combination],
                        }))
                      }
                    />
                  )}
                  {(team.combinations ?? []).length === 0 ? (
                    <p className="text-sm text-zinc-500">{t.teamPage.noCombinations}</p>
                  ) : (
                    (team.combinations ?? []).map((combination, index, all) => (
                      <TeamCombinationCard
                        key={combination.id}
                        combination={combination}
                        index={index}
                        total={all.length}
                        teamPokemon={team.pokemon}
                        record={combinationRecord(combination, tournaments, team.id)}
                        onUpdate={(updater) => updateCombination(combination.id, updater)}
                        onMove={(direction) => moveCombination(combination.id, direction)}
                        onRemove={() => removeCombination(combination.id)}
                      />
                    ))
                  )}
                  <Button
                    variant="outline"
                    onClick={addCombination}
                    className="flex items-center gap-1.5 self-start"
                  >
                    <Icon name={IconName.Add} size={16} />
                    {t.teamPage.addCombination}
                  </Button>
                </section>

                {/* Titled like the combinations beside it — no card around the editor. */}
                <section
                  aria-label={t.teamPage.notes}
                  className={cn(
                    "flex-col gap-3 lg:flex",
                    strategySection === "notes" ? "flex" : "hidden",
                  )}
                >
                  <h2 className="hidden h-8 items-center text-xs font-semibold tracking-wide text-zinc-500 uppercase lg:flex">
                    {t.teamPage.notes}
                  </h2>
                  {/* What the team's data says, live; a team's notes from before below it. */}
                  <TeamWatchouts
                    pokemon={team.pokemon}
                    regulationId={team.regulationIds[0]}
                    showThreats={flags.teamThreats || isStaff}
                    showMeta={flags.teamArchetype || isStaff}
                    onOpenTab={selectTab}
                    onPrepTeam={(name, members) =>
                      addPasteToOpponents({
                        name,
                        paste: formatTeamPaste(members),
                        regulationId: selectedRegulationId,
                        opponents: personal.opponents,
                        addOpponents: personal.addOpponents,
                      })
                    }
                    opponents={personal.opponents
                      .filter((opponent) => opponent.regulationId === selectedRegulationId)
                      .map((opponent) => ({
                        id: opponent.id,
                        label: opponent.label,
                        pokemon: opponent.team.pokemon,
                      }))}
                    findOpponent={(members) => {
                      // The same six Pokémon (Megas as their base), whatever their sets.
                      const key = teamKey(members.map((mon) => mon.species));
                      return personal.opponents.find(
                        (opponent) =>
                          opponent.regulationId === selectedRegulationId &&
                          teamKey(opponent.team.pokemon.map((mon) => mon.species)) === key,
                      );
                    }}
                    pinnedTeams={team.watchTeams ?? []}
                    onPinnedTeamsChange={(keys) =>
                      updateTeam(teamId, (current) => {
                        const next = { ...current };
                        // `delete`, not `undefined` — Firestore rejects undefined values.
                        if (keys.length) next.watchTeams = keys;
                        else delete next.watchTeams;
                        return next;
                      })
                    }
                    pinned={team.watchPokemon ?? []}
                    onPinnedChange={(species) =>
                      updateTeam(teamId, (current) => {
                        const next = { ...current };
                        // `delete`, not `undefined` — Firestore rejects undefined values.
                        if (species.length) next.watchPokemon = species;
                        else delete next.watchPokemon;
                        return next;
                      })
                    }
                    onAddToNotes={
                      hasOldNotes
                        ? (html) =>
                            updateTeam(teamId, (current) => ({
                              ...current,
                              notes: !hasRichText(current.notes) ? html : `${current.notes}${html}`,
                            }))
                        : undefined
                    }
                  />
                  {hasOldNotes && (
                    <RichTextEditor
                      value={team.notes ?? ""}
                      onChange={(notes) => updateTeam(teamId, (t) => ({ ...t, notes }))}
                      placeholder={t.teamPage.notesPlaceholder}
                      ariaLabel={t.teamPage.notesLabel}
                    />
                  )}
                </section>
              </div>
            )}

            {/* What the team is weak to and what it can hit — see src/lib/teamCoverage.ts. */}
            {activeTab === "coverage" && (
              <TeamCoverage pokemon={team.pokemon} regulationId={team.regulationIds[0]} />
            )}

            {/* The metagame's common sets calced against the team — see src/lib/threats/. */}
            {activeTab === "threats" && (
              <TeamThreats pokemon={team.pokemon} regulationId={team.regulationIds[0]} />
            )}

            {activeTab === "meta" && (
              <TeamMetaMatchups pokemon={team.pokemon} regulationId={team.regulationIds[0]} />
            )}

            {/* Speed Tiers' My team view for this team (docs/team-speed-tiers.md), in
              its first regulation. */}
            {activeTab === "speed" && speedRegulation && (
              <TeamSpeedTiers
                teams={[team]}
                hideTeamPicker
                regulationId={speedRegulation.id}
                regulationLabel={t.common.regulationLabel(speedRegulation.label)}
                speciesKeys={speedRegulation.speciesKeys}
                megaStoneItemsForSpecies={speedRegulation.megaStoneItemsForSpecies}
                updateTeam={updateTeam}
              />
            )}

            {/* Each Pokémon's card (collapsed to its sprite header until clicked)
              with its saved calcs underneath. Columns are independent, so
              expanding one card or one list never stretches the others. */}
            {activeTab === "calcs" && (
              <div className="flex flex-col gap-3">
                {clearingCalcs && (
                  <Modal
                    onClose={() => setClearingCalcs(null)}
                    labelledBy="confirm-clear-calcs-title"
                  >
                    <ModalTitle id="confirm-clear-calcs-title" className="mb-2">
                      {clearingCalcs.target.kind === "pokemon"
                        ? t.pokemonCard.confirmClearPokemonCalcsTitle(
                            clearingCalcs.target.name,
                            clearingCalcs.ids.length,
                          )
                        : clearingCalcs.target.kind === "changed"
                          ? t.pokemonCard.confirmClearChangedTitle(clearingCalcs.ids.length)
                          : t.pokemonCard.confirmClearCalcsTitle(clearingCalcs.ids.length)}
                    </ModalTitle>
                    <ModalDescription>
                      {clearingCalcs.target.kind === "pokemon"
                        ? t.pokemonCard.confirmClearPokemonCalcsBody
                        : clearingCalcs.target.kind === "changed"
                          ? t.pokemonCard.confirmClearChangedBody
                          : t.pokemonCard.confirmClearCalcsBody}
                    </ModalDescription>
                    <div className="flex gap-2">
                      <Button
                        variant="danger"
                        onClick={() => {
                          const ids = new Set(clearingCalcs.ids);
                          updateTeam(teamId, (t) => ({
                            ...t,
                            calcs: (t.calcs ?? []).filter((calc) => !ids.has(calc.id)),
                          }));
                          setClearingCalcs(null);
                        }}
                      >
                        {clearingCalcs.target.kind === "pokemon"
                          ? t.pokemonCard.clearPokemonCalcs(clearingCalcs.target.name)
                          : clearingCalcs.target.kind === "changed"
                            ? t.pokemonCard.clearChangedCount(clearingCalcs.ids.length)
                            : t.pokemonCard.clearCalcs}
                      </Button>
                      <Button variant="outline" onClick={() => setClearingCalcs(null)}>
                        {t.common.cancel}
                      </Button>
                    </div>
                  </Modal>
                )}
                <TeamCalcsByKo
                  allCalcs={team.calcs ?? []}
                  showSaved={showSavedCalcs}
                  showMeta={showMetaCalcs}
                  onShowSavedChange={setShowSavedCalcs}
                  onShowMetaChange={setShowMetaCalcs}
                  onClearCalcs={(ids, target) => setClearingCalcs({ ids, target })}
                  calcs={(team.calcs ?? []).filter(matchesCalcSearch)}
                  teamPokemon={team.pokemon}
                  searchTerms={calcSearchTerms}
                  regulationId={team.regulationIds[0]}
                  onRemoveCalc={(id) =>
                    updateTeam(teamId, (t) => ({
                      ...t,
                      calcs: (t.calcs ?? []).filter((calc) => calc.id !== id),
                    }))
                  }
                />
              </div>
            )}

            {activeTab === "matchups" &&
              // A collaborative team's matchups are its group's, managed right here.
              (team.collab ? (
                collabGroup ? (
                  <CollabTeamMatchups team={team} group={collabGroup} />
                ) : (
                  <LoadingState />
                )
              ) : (
                <TeamMatchupsList team={team} lists={matchupLists} isLoading={isMatchupsLoading} />
              ))}

            {activeTab === "stats" && (
              <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
                {usageStats.every((stat) => stat.timesPicked === 0) ? (
                  <p className="text-sm text-zinc-500">
                    {t.teamPage.noGames.before}
                    <Link href="/tournaments" className="text-zinc-600 hover:underline">
                      {t.teamPage.noGames.link}
                    </Link>
                    {t.teamPage.noGames.after}
                  </p>
                ) : (
                  <table className="w-full text-xs text-zinc-700">
                    <thead>
                      <tr className="text-zinc-500">
                        <th className="py-1 text-left font-normal">{t.teamPage.statsPokemon}</th>
                        <th className="text-right font-normal">{t.teamPage.statsPicked}</th>
                        <th className="text-right font-normal">{t.teamPage.statsWins}</th>
                        <th className="text-right font-normal">{t.teamPage.statsLosses}</th>
                        <th className="text-right font-normal">{t.teamPage.statsWinRate}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usageStats.map((stat) => (
                        <tr key={stat.index} className="border-t border-zinc-100">
                          <td className="flex items-center gap-2 py-1.5">
                            <span className="relative h-6 w-6 shrink-0">
                              <PokemonSprite species={stat.pokemon.species} fill icon />
                            </span>
                            <span className="truncate font-medium text-zinc-900">
                              {pokemonText.species(stat.pokemon.species)}
                            </span>
                          </td>
                          <td className="text-right">{stat.timesPicked}</td>
                          <td className="text-right text-green-700">{stat.wins}</td>
                          <td className="text-right text-red-600">{stat.losses}</td>
                          <td className="text-right font-medium">
                            {stat.timesPicked > 0
                              ? `${Math.round((stat.wins / stat.timesPicked) * 100)}%`
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
          {/* Over the report, from the right — on every screen size. */}
          {team.collab && (
            <Drawer open={isActivityOpen} onOpenChange={setIsActivityOpen} swipeDirection="right">
              <DrawerContent>
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3">
                  <DrawerTitle className="text-sm font-semibold text-zinc-900">
                    {t.activity.title}
                  </DrawerTitle>
                  <IconButton
                    variant="ghost"
                    onClick={() => setIsActivityOpen(false)}
                    aria-label={t.common.close}
                    title={t.common.close}
                  >
                    <Icon name={IconName.Close} size={18} />
                  </IconButton>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-4">
                  {isActivityOpen && <TeamActivityList teamId={team.id} group={collabGroup} />}
                </div>
              </DrawerContent>
            </Drawer>
          )}
        </div>
      )}
    </div>
  );
}
