"use client";

import { RegulationSelect, Select } from "@/components/Select";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { Team } from "@/types";
import { useTeamFolders } from "@/hooks/useTeamFolders";
import { useTeamFoldersCollapsed } from "@/hooks/useTeamFoldersCollapsed";
import {
  BOXES_FOLDER,
  folderOf,
  sortedFolders,
  teamSortOrder,
  teamsInFolder,
  rememberMyTeamsFolder,
} from "@/lib/myTeamFolders";
import { RowActionsMenu } from "../RowActionsMenu";
import { toast } from "../Toast";
import { REGULATIONS } from "@/data/regulations";
import {
  isTeamArchived,
  isBox,
  isMarkedWip,
  isTeamWip,
  setTeamWip,
  addRegulationTag,
  removeRegulationTag,
} from "@/lib/team";
import { teamTournamentSummary, type TeamTournamentSummary } from "@/lib/tournament";
import { useTournaments } from "@/hooks/useTournaments";
import { useAuth } from "@/hooks/useAuth";
import { setGroupRegulation } from "@/lib/firebase";
import { copyTeamExport } from "@/lib/teamExport";
import { foldForSearch, parseSearchTerms, pokemonMatchesQuery } from "@/lib/pokemonMatchesQuery";
import { TeamRoster } from "../TeamRoster";
import { Modal, ModalDescription, ModalTitle } from "../Modal";
import { SearchField } from "../SearchField";
import { TeamRegulationTags } from "../TeamRegulationTags";
import { Icon } from "../Icon";
import { IconName } from "@/enums";
import { useMessages, usePokemonText } from "@/hooks/useLanguage";
import { cn } from "@/lib/utils";
import { Button, IconButton } from "@/components/Button";
import { LoadingState } from "@/components/LoadingState";

interface MyTeamsSectionProps {
  teams: Team[];
  /** Your boxes — listed under Boxes in the panel, never with the teams. */
  boxes: Team[];
  isLoading: boolean;
  duplicateTeam: (id: string) => void;
  updateTeam: (id: string, updater: (team: Team) => Team) => void;
  removeTeam: (id: string) => void;
  archiveTeam: (id: string) => void;
  unarchiveTeam: (id: string) => void;
  reorderTeams: (
    orderedIds: string[],
    sortOrderOf?: (team: Team) => number,
  ) => Record<string, number>;
  /** Lifted up to the page (see teams/page.tsx) so MyTeamHeader's team switcher can scope its offered list to the same regulation this section's list is already filtered by. */
  selectedRegulationId: string;
  setSelectedRegulationId: (id: string) => void;
}

type Tab = "active" | "archived";

/** ?folder= for the teams in no folder. */
const UNFILED = "none";
/** ?folder= for the archived teams — the panel's last entry, once there are any. */
const ARCHIVED = "archived";
/** ?folder= for the teams still being built (see isTeamWip) — in the panel while there are any. */
const WIP = "wip";

/** The phone folder dropdown's value for "All teams" (its other values are `pick`s). */
const ALL_TEAMS = "all";
/** The phone folder dropdown's last option, which opens the New folder dialog instead of picking. */
const NEW_FOLDER = "__new-folder";

/** "My Teams" list page's content — search, regulation switcher, active/archived tabs, add/edit/archive/delete, each row navigating to /teams/[id] on click. Mirrors OpponentsSection's structure, simplified (no bulk import/mass-clear — these are your own handful of teams, not a big opponent list). */
export function MyTeamsSection({
  teams,
  boxes,
  isLoading: isTeamsLoading,
  duplicateTeam,
  updateTeam,
  removeTeam,
  archiveTeam,
  unarchiveTeam,
  reorderTeams,
  selectedRegulationId,
  setSelectedRegulationId,
}: MyTeamsSectionProps) {
  const t = useMessages();
  const pokemonText = usePokemonText();
  const router = useRouter();
  const { tournaments } = useTournaments();
  const { user } = useAuth();
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const { isCollapsed: foldersCollapsed, toggleCollapsed: toggleFoldersCollapsed } =
    useTeamFoldersCollapsed();
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  // Whether a dragged team would land below the row it's over (its lower half) or above it.
  const [dropAfter, setDropAfter] = useState(false);
  // Folders (docs/team-folders.md): yours, the team being moved, and the
  // new/rename folder dialog's draft (no id: a new folder).
  const teamFolders = useTeamFolders();
  // The folders hold your order for collaborative teams, so the list waits for them too.
  const isLoading = isTeamsLoading || teamFolders.isLoading;
  const orderedFolders = sortedFolders(teamFolders.folders);
  /** A team's place in the list (a collaborative team's as you've set it). */
  const orderOf = (team: Team) => teamSortOrder(teamFolders.folders, team);
  const hasFolders = orderedFolders.length > 0;
  // What the folder panel has picked (?folder=, so Back and returning from a
  // team keep it): a folder, "none" (teams in no folder), or nothing (all teams).
  const searchParams = useSearchParams();
  const folderParam = searchParams.get("folder");
  // So a team page's way back returns here (myTeamsHref).
  useEffect(() => rememberMyTeamsFolder(folderParam), [folderParam]);
  const openFolder = orderedFolders.find((folder) => folder.id === folderParam) ?? null;
  const showingUnfiled = folderParam === UNFILED && hasFolders;
  const [movingTeamId, setMovingTeamId] = useState<string | null>(null);
  const [folderDraft, setFolderDraft] = useState<{ id?: string; name: string } | null>(null);

  // Highest sortOrder first, matching sortByCustomOrder in useMyTeams — this
  // component gets the raw (unsorted) teams array from the page, so it needs
  // its own copy of the ordering to render and drag-reorder correctly.
  const regulationTeams = teams
    .filter((team) => team.regulationIds.includes(selectedRegulationId))
    .sort((a, b) => orderOf(b) - orderOf(a));
  const activeRegulationTeams = regulationTeams.filter((team) => !isTeamArchived(team));
  const archivedRegulationTeams = regulationTeams.filter(isTeamArchived);
  // No teams at all in this regulation: the "No teams yet" empty state has the
  // page to itself — no folder panel/chips, and no toolbar (it has its own Create team).
  const isEmpty =
    !isLoading &&
    regulationTeams.length === 0 &&
    !boxes.some((box) => box.regulationIds.includes(selectedRegulationId));
  // Archived teams are their own entry in the folder panel; everywhere else
  // (All teams, a folder, No folder) shows active teams only.
  const showingArchived = folderParam === ARCHIVED && archivedRegulationTeams.length > 0;
  const tab: Tab = showingArchived ? "archived" : "active";
  const tabTeams = showingArchived ? archivedRegulationTeams : activeRegulationTeams;
  // Under construction: the active teams still being built, whatever folder
  // they're in. They wait there rather than in All teams and the folders.
  const wipRegulationTeams = activeRegulationTeams.filter(isTeamWip);
  const finishedRegulationTeams = activeRegulationTeams.filter((team) => !isTeamWip(team));
  const showingWip = folderParam === WIP && wipRegulationTeams.length > 0;
  // Boxes: up to 30 Pokémon each to copy into teams — their own entry, always
  // there, and listed in All teams too.
  const regulationBoxes = boxes.filter(
    (box) => box.regulationIds.includes(selectedRegulationId) && !isTeamArchived(box),
  );
  const showingBoxes = folderParam === BOXES_FOLDER;
  const isAllTeams =
    !openFolder && !showingUnfiled && !showingArchived && !showingWip && !showingBoxes;
  // All teams lists the boxes too, among the teams in your order.
  const allTeamsList = [...finishedRegulationTeams, ...regulationBoxes].sort(
    (a, b) => orderOf(b) - orderOf(a),
  );

  const searchTerms = parseSearchTerms(searchQuery);
  const isSearching = searchTerms.length > 0;
  // What All teams and the folders list: the finished active teams — or the
  // archived ones. A search looks through the WIP ones too, so it finds any team.
  const listedTeams = showingArchived
    ? archivedRegulationTeams
    : isSearching
      ? activeRegulationTeams
      : finishedRegulationTeams;
  // A search in All teams looks through the boxes too.
  const allTeamsPicked = isSearching
    ? [...activeRegulationTeams, ...regulationBoxes].sort((a, b) => orderOf(b) - orderOf(a))
    : allTeamsList;
  // All teams, the picked folder's, Work in progress or Archived; search looks within them.
  const pickedTeams = openFolder
    ? teamsInFolder(listedTeams, teamFolders.folders, openFolder.id)
    : showingUnfiled
      ? teamsInFolder(listedTeams, teamFolders.folders, null)
      : showingWip
        ? wipRegulationTeams
        : showingBoxes
          ? regulationBoxes
          : showingArchived
            ? listedTeams
            : allTeamsPicked;
  // The WIP teams the picked entry would hold but leaves to Work in progress.
  const hiddenWip =
    showingArchived || showingWip || showingBoxes
      ? 0
      : openFolder
        ? teamsInFolder(wipRegulationTeams, teamFolders.folders, openFolder.id).length
        : showingUnfiled
          ? teamsInFolder(wipRegulationTeams, teamFolders.folders, null).length
          : wipRegulationTeams.length;
  const visibleTeams = isSearching
    ? pickedTeams.filter(
        (team) =>
          foldForSearch(team.name).includes(foldForSearch(searchQuery.trim())) ||
          searchTerms.every((term) =>
            team.pokemon.some((mon) => pokemonMatchesQuery(mon, term, pokemonText)),
          ),
      )
    : pickedTeams;
  const isFiltered =
    !!openFolder || showingUnfiled || showingArchived || showingWip || showingBoxes;

  /** Picks an entry in the panel (UNFILED: teams in none; ARCHIVED; WIP; null: all teams). */
  function pickFolder(folderId: string | null) {
    router.push(folderId ? `/teams?folder=${encodeURIComponent(folderId)}` : "/teams", {
      scroll: false,
    });
  }

  function toggleSearch() {
    setIsSearchOpen((open) => {
      const next = !open;
      if (!next) setSearchQuery("");
      return next;
    });
  }

  /**
   * A new team starts in the Team Builder (a whole team can be pasted there
   * too, via Import / Export), in the regulation this list is showing — and
   * the folder that's open.
   */
  function createTeam() {
    const params = new URLSearchParams({ regulation: selectedRegulationId });
    // Under Boxes, it's a new box.
    if (showingBoxes) {
      params.set("box", "1");
      router.push(`/team-builder?${params}`);
      return;
    }
    // Made from inside a folder, it's filed there (see the Team Builder page).
    if (openFolder) params.set("folder", openFolder.id);
    router.push(`/team-builder?${params}`);
  }

  /**
   * Drops `draggedId` onto `targetId`'s position within `tabTeams` — the
   * current tab's regulation-scoped list, same set the row `<li>`s are
   * rendered from — and persists the new order. Never touches teams outside
   * that list (a different regulation, or the other Active/Archived tab),
   * matching reorderTeams' contract in src/lib/team.ts.
   */
  /** Moves the dragged team above `targetId`'s row, or below it (`after`). */
  function handleDrop(targetId: string, after: boolean) {
    setDragOverId(null);
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }
    // Boxes reorder among themselves; in All teams, among the teams too.
    const ids = (
      showingBoxes
        ? regulationBoxes
        : isAllTeams
          ? [...tabTeams, ...regulationBoxes].sort((a, b) => orderOf(b) - orderOf(a))
          : tabTeams
    ).map((team) => team.id);
    const fromIndex = ids.indexOf(draggedId);
    const targetIndex = ids.indexOf(targetId);
    if (fromIndex === -1 || targetIndex === -1) {
      setDraggedId(null);
      return;
    }
    ids.splice(fromIndex, 1);
    const toIndex = ids.indexOf(targetId) + (after ? 1 : 0);
    ids.splice(toIndex, 0, draggedId);
    // Your own teams are saved with them; a collaborative team's place is yours, kept with your folders.
    const collabOrders = reorderTeams(ids, orderOf);
    if (Object.keys(collabOrders).length > 0) teamFolders.setTeamOrder(collabOrders);
    setDraggedId(null);
  }

  /**
   * Untags a regulation. A collaborative team's first regulation is its
   * group's (docs/collaborative-teams.md), so when the owner removes it the
   * group moves to the one that's first now.
   */
  function untagRegulation(team: Team, regulationId: string) {
    const remaining = team.regulationIds.filter((id) => id !== regulationId);
    updateTeam(team.id, (current) => removeRegulationTag(current, regulationId));
    if (team.collab && regulationId === team.regulationIds[0] && remaining[0]) {
      setGroupRegulation(team.collab.groupId, remaining[0]).catch((error) => {
        console.error("[collab team] moving the group's regulation failed:", error);
        toast.error(t.regulationTags.moveFailed);
      });
    }
  }

  const confirmRemoveTeam = confirmRemoveId
    ? ([...teams, ...boxes].find((team) => team.id === confirmRemoveId) ?? null)
    : null;

  function confirmRemove() {
    if (!confirmRemoveId) return;
    removeTeam(confirmRemoveId);
    setConfirmRemoveId(null);
  }

  const canSearch = !isLoading && tabTeams.length > 0;

  const regulationControl =
    REGULATIONS.length > 1 ? (
      <RegulationSelect value={selectedRegulationId} onChange={setSelectedRegulationId} />
    ) : (
      <span className="shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-500">
        {REGULATIONS[0] && t.common.regulationLabel(REGULATIONS[0].label)}
      </span>
    );

  // Hidden once search is open — the field itself (below) has its own icon,
  // and its trailing button takes over closing search.
  const searchToggleButton = canSearch && !isSearchOpen && (
    <button
      type="button"
      onClick={toggleSearch}
      aria-label={t.myTeams.searchTeams}
      aria-expanded={isSearchOpen}
      title={t.myTeams.searchHint}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700"
    >
      <Icon name={IconName.Search} size={18} />
    </button>
  );

  /** One team's row — `index` stripes the list. */
  /** The team's tournament record, on its name's line — opens its Tournament stats. */
  function renderTournamentStats(team: Team, summary: TeamTournamentSummary) {
    const stats = t.myTeams.tournamentStats;
    const { wins, losses, ties } = summary;
    const record = ties ? `${wins}–${losses}–${ties}` : `${wins}–${losses}`;
    const parts = [
      summary.best && stats.best(summary.best.placement, summary.best.participantCount),
      summary.winRate !== null && stats.winRate(`${Math.round(summary.winRate * 100)}%`),
      summary.matches > 0 && stats.matches(summary.matches, record),
      stats.tournaments(summary.tournaments),
    ].filter(Boolean);
    return (
      <Link
        href={`/teams/${team.id}?tab=stats`}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        draggable={false}
        aria-label={`${stats.label}: ${parts.join(" · ")}`}
        className="flex w-fit items-center gap-1.5 rounded text-xs text-zinc-600 hover:text-zinc-900 hover:underline"
      >
        <Icon name={IconName.BarChart} size={14} className="shrink-0 text-zinc-500" />
        <span>
          {parts.map((part, at) => (
            <span key={at}>
              {at > 0 && " · "}
              <span
                className={at === 0 && summary.best ? "font-semibold text-zinc-800" : undefined}
              >
                {part}
              </span>
            </span>
          ))}
        </span>
      </Link>
    );
  }

  function renderTeamRow(team: Team, index: number) {
    const summary = teamTournamentSummary(tournaments, team.id);
    const box = isBox(team);
    // A box has no Team Report: it opens in the Team Builder.
    const href = box ? `/teams/${team.id}/edit` : `/teams/${team.id}`;
    const canDrag = !isSearching;
    // Where the dragged team would land: a line above or below this row.
    const dropLine =
      dragOverId === team.id && draggedId && draggedId !== team.id
        ? dropAfter
          ? "bottom"
          : "top"
        : null;
    return (
      <li
        key={team.id}
        role="link"
        tabIndex={0}
        onClick={() => router.push(href)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            router.push(href);
          }
        }}
        // Whole-row draggable rather than a dedicated handle-only drag
        // zone — simpler, and a plain click (no pointer movement)
        // still fires normally, so the row's onClick navigation above
        // is unaffected. Disabled while searching since visibleTeams
        // then isn't the full tab list reorderTeams operates over.
        draggable={canDrag}
        onDragStart={(event) => {
          event.stopPropagation();
          setDraggedId(team.id);
          event.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={() => {
          setDraggedId(null);
          setDragOverId(null);
        }}
        onDragOver={(event) => {
          if (!draggedId) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          const rect = event.currentTarget.getBoundingClientRect();
          const after = event.clientY > rect.top + rect.height / 2;
          if (dragOverId !== team.id) setDragOverId(team.id);
          if (dropAfter !== after) setDropAfter(after);
        }}
        onDrop={(event) => {
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          handleDrop(team.id, event.clientY > rect.top + rect.height / 2);
        }}
        className={cn(
          "relative flex gap-3 p-4 first:rounded-t-lg last:rounded-b-lg",
          canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
          index % 2 === 0 ? "bg-zinc-200" : "bg-zinc-100",
          draggedId === team.id && "opacity-40",
        )}
      >
        {dropLine && (
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-x-2 z-10 h-1 rounded-full bg-zinc-700",
              dropLine === "top" ? "-top-0.5" : "-bottom-0.5",
            )}
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {canDrag && (
              <Icon
                name={IconName.DragIndicator}
                size={16}
                className="-ml-1 shrink-0 text-zinc-400"
              />
            )}
            <span
              title={team.name}
              className="max-w-xs truncate text-xs font-semibold tracking-wide text-zinc-600 uppercase"
            >
              {team.name}
            </span>
            {!isTeamArchived(team) && isTeamWip(team) && (
              <span
                title={t.myTeams.wipHint}
                className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-amber-800 uppercase dark:bg-amber-900/40 dark:text-amber-300"
              >
                {t.myTeams.wip}
              </span>
            )}
            {team.collab && (
              <span
                title={t.collab.collaborativeBadge}
                className="flex items-center gap-1 rounded-full bg-zinc-300 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-zinc-600 uppercase"
              >
                <Icon name={IconName.Group} size={12} />
                {t.collab.collaborativeBadge}
              </span>
            )}
            <TeamRegulationTags
              team={team}
              onTag={(regulationId) =>
                updateTeam(team.id, (current) => addRegulationTag(current, regulationId))
              }
              onUntag={(regulationId) => untagRegulation(team, regulationId)}
              // A collaborative team's main regulation is its group's: only the owner moves it.
              lockedRegulationId={
                team.collab && team.collab.ownerUid !== user?.uid
                  ? team.regulationIds[0]
                  : undefined
              }
            />
            {/* The team's tournament record beside its tags, in the row's spare width. */}
            {summary && <span className="ml-2">{renderTournamentStats(team, summary)}</span>}
          </div>
          {/* Natural width at md+: TeamRoster switches to fixed-px
              tiles there, and stretching this wrapper would space them
              apart. On phones its fluid tiles need the full width. */}
          <div className="min-w-0 md:w-fit">
            <TeamRoster
              compact={box}
              pokemon={team.pokemon}
              isMatch={
                isSearching
                  ? (mon) => searchTerms.some((term) => pokemonMatchesQuery(mon, term, pokemonText))
                  : undefined
              }
            />
          </div>
        </div>
        {/* The row's actions: Duplicate (its own icon on desktop; in the ⋯ on phones),
            and a ⋯ with the rest — Copy team among them. Clicks and
            Enter/Space stop here so they don't also open the team. */}
        <div
          role="group"
          aria-label={t.myTeams.teamOptions(team.name)}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          className="flex shrink-0 items-start gap-1"
        >
          <IconButton
            variant="ghost"
            onClick={() => duplicateTeam(team.id)}
            aria-label={t.myTeams.duplicate}
            title={t.myTeams.duplicate}
            className="hidden h-8 w-8 text-zinc-500 hover:bg-zinc-50 md:flex"
          >
            <Icon name={IconName.ContentCopy} size={18} />
          </IconButton>
          <RowActionsMenu
            label={t.myTeams.teamOptions(team.name)}
            // A box lives under Boxes, not in a folder.
            middleAction={
              box
                ? undefined
                : {
                    label: t.teamFolders.moveTo,
                    icon: IconName.Folder,
                    onClick: () => setMovingTeamId(team.id),
                  }
            }
            extraActions={[
              {
                label: t.teamPage.copyTeam,
                icon: IconName.ContentPaste,
                onClick: () => copyTeamExport(team.pokemon, "closed"),
              },
              // A complete team can be marked WIP by hand, and unmarked; an
              // incomplete one is WIP until it's complete.
              ...(isTeamArchived(team) || box
                ? []
                : isMarkedWip(team)
                  ? [
                      {
                        label: t.myTeams.markFinished,
                        icon: IconName.Check,
                        onClick: () => updateTeam(team.id, (current) => setTeamWip(current, false)),
                      },
                    ]
                  : isTeamWip(team)
                    ? []
                    : [
                        {
                          label: t.myTeams.markWip,
                          icon: IconName.Edit,
                          onClick: () =>
                            updateTeam(team.id, (current) => setTeamWip(current, true)),
                        },
                      ]),
              // Desktop has its own Duplicate button beside the ⋯.
              {
                label: t.myTeams.duplicate,
                icon: IconName.ContentCopy,
                onClick: () => duplicateTeam(team.id),
                className: "md:hidden",
              },
              // A collaborative team is left or stopped from its page (Collaborate).
              // A box is removed, not archived.
              ...(team.collab || box
                ? []
                : [
                    !isTeamArchived(team)
                      ? {
                          label: t.myTeams.archive,
                          icon: IconName.Archive,
                          onClick: () => archiveTeam(team.id),
                        }
                      : {
                          label: t.myTeams.unarchive,
                          icon: IconName.Unarchive,
                          onClick: () => unarchiveTeam(team.id),
                        },
                  ]),
            ]}
            onRemove={team.collab ? undefined : () => setConfirmRemoveId(team.id)}
            removeLabel={box ? t.boxes.remove : t.myTeams.removeTeam}
          />
        </div>
      </li>
    );
  }

  /**
   * A panel entry a team can be dropped on: a folder or No folder files it
   * there (`folderId`, null: none); Archived (ARCHIVED) archives it.
   */
  function folderDropProps(folderId: string | null) {
    const dropKey = `folder:${folderId ?? UNFILED}`;
    return {
      isOver: dragOverId === dropKey,
      onDragOver: (event: React.DragEvent) => {
        // A box isn't filed or archived by dragging.
        if (!draggedId || boxes.some((box) => box.id === draggedId)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        if (dragOverId !== dropKey) setDragOverId(dropKey);
      },
      onDragLeave: () => {
        if (dragOverId === dropKey) setDragOverId(null);
      },
      onDrop: (event: React.DragEvent) => {
        event.preventDefault();
        const dragged = draggedId ? teams.find((team) => team.id === draggedId) : undefined;
        if (dragged && folderId === ARCHIVED) {
          // A collaborative team is left or stopped from its page, not archived.
          if (!dragged.collab && !isTeamArchived(dragged)) archiveTeam(dragged.id);
        } else if (dragged) {
          teamFolders.moveTeam(dragged.id, folderId);
        }
        setDraggedId(null);
        setDragOverId(null);
      },
    };
  }

  /** A folder's ⋮: rename, move up / down, delete (its teams stay, unfiled). */
  function folderMenu(folderId: string, name: string) {
    const index = orderedFolders.findIndex((folder) => folder.id === folderId);
    return (
      <RowActionsMenu
        label={t.teamFolders.options(name)}
        triggerClassName="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-300/60 hover:text-zinc-800 aria-expanded:bg-zinc-300/60"
        extraActions={[
          {
            label: t.teamFolders.rename,
            icon: IconName.Edit,
            onClick: () => setFolderDraft({ id: folderId, name }),
          },
          {
            label: t.teamFolders.moveUp,
            icon: IconName.ArrowUpward,
            onClick: () => teamFolders.moveFolder(folderId, -1),
            disabled: index <= 0,
          },
          {
            label: t.teamFolders.moveDown,
            icon: IconName.ArrowDownward,
            onClick: () => teamFolders.moveFolder(folderId, 1),
            disabled: index === orderedFolders.length - 1,
          },
          {
            label: t.teamFolders.delete,
            icon: IconName.Delete,
            onClick: () => {
              teamFolders.deleteFolder(folderId);
              if (openFolder?.id === folderId) router.replace("/teams", { scroll: false });
            },
          },
        ]}
      />
    );
  }

  /**
   * One entry of the folder panel: picks it on click; a folder (or No folder)
   * also takes dropped teams, and a folder has its ⋮.
   */
  function renderPanelEntry(entry: {
    key: string;
    /** What picking it sets ?folder= to (null: none — all teams). */
    pick: string | null;
    /** A folder's id (it has a ⋮), or what a drop does (see folderDropProps). */
    folderId: string | null;
    name: string;
    count: number;
    isPicked: boolean;
    icon: IconName;
    droppable: boolean;
  }) {
    const { isOver, ...drop } = folderDropProps(entry.folderId);
    const hasMenu = !!entry.folderId && entry.folderId !== ARCHIVED && !foldersCollapsed;
    // A folder's ⋮ shows in place of its count on hover or focus, on the picked
    // folder, and while its menu is open — not a bordered circle on every row.
    const menuShown =
      "group-hover:flex group-focus-within:flex group-has-[[aria-expanded=true]]:flex";
    return (
      <li
        key={entry.key}
        {...(entry.droppable ? drop : {})}
        className={cn(
          "group flex items-center rounded-lg",
          entry.isPicked ? "bg-zinc-200" : "hover:bg-zinc-100",
          entry.droppable && isOver && "outline outline-2 -outline-offset-2 outline-zinc-500",
        )}
      >
        <button
          type="button"
          onClick={() => pickFolder(entry.pick)}
          aria-current={entry.isPicked ? "true" : undefined}
          aria-label={foldersCollapsed ? `${entry.name} · ${entry.count}` : undefined}
          title={foldersCollapsed ? `${entry.name} · ${entry.count}` : undefined}
          className={cn(
            "flex min-w-0 flex-1 items-center gap-2 py-2 text-left text-sm",
            foldersCollapsed ? "justify-center px-0" : "px-3",
          )}
        >
          <Icon name={entry.icon} size={18} className="shrink-0 text-zinc-500" />
          {!foldersCollapsed && (
            <>
              <span
                className={cn(
                  "min-w-0 flex-1 truncate",
                  entry.isPicked ? "font-semibold text-zinc-900" : "text-zinc-700",
                )}
              >
                {entry.name}
              </span>
              <span
                className={cn(
                  "shrink-0 text-xs text-zinc-500 tabular-nums",
                  hasMenu &&
                    (entry.isPicked
                      ? "hidden"
                      : "group-focus-within:hidden group-hover:hidden group-has-[[aria-expanded=true]]:hidden"),
                )}
              >
                {entry.count}
              </span>
            </>
          )}
        </button>
        {hasMenu && (
          <span
            className={cn("mr-1 items-center", entry.isPicked ? "flex" : cn("hidden", menuShown))}
          >
            {folderMenu(entry.folderId!, entry.name)}
          </span>
        )}
      </li>
    );
  }

  const panelEntries = [
    {
      key: "all",
      pick: null,
      folderId: null,
      name: t.teamFolders.allTeams,
      count: allTeamsList.length,
      isPicked: !isFiltered,
      // Not a folder icon: told apart from the folders in the collapsed rail.
      icon: IconName.FormatListBulleted,
      droppable: false,
    },
    ...orderedFolders.map((folder) => ({
      key: folder.id,
      pick: folder.id,
      folderId: folder.id,
      name: folder.name,
      count: teamsInFolder(finishedRegulationTeams, teamFolders.folders, folder.id).length,
      isPicked: openFolder?.id === folder.id,
      icon: IconName.Folder,
      droppable: true,
    })),
    ...(hasFolders
      ? [
          {
            key: UNFILED,
            pick: UNFILED,
            folderId: null,
            name: t.teamFolders.noFolder,
            count: teamsInFolder(finishedRegulationTeams, teamFolders.folders, null).length,
            isPicked: showingUnfiled,
            icon: IconName.Close,
            droppable: true,
          },
        ]
      : []),
    ...(wipRegulationTeams.length > 0
      ? [
          {
            key: WIP,
            pick: WIP,
            // Not a folder: it's worked out from the team, so nothing drops onto it.
            folderId: null,
            name: t.teamFolders.wip,
            count: wipRegulationTeams.length,
            isPicked: showingWip,
            icon: IconName.Edit,
            droppable: false,
          },
        ]
      : []),
    {
      key: BOXES_FOLDER,
      pick: BOXES_FOLDER,
      // Not a folder: boxes aren't filed by dropping.
      folderId: null,
      name: t.boxes.title,
      count: regulationBoxes.length,
      isPicked: showingBoxes,
      icon: IconName.Inventory,
      droppable: false,
    },
    ...(archivedRegulationTeams.length > 0
      ? [
          {
            key: ARCHIVED,
            pick: ARCHIVED,
            folderId: ARCHIVED,
            name: t.teamFolders.archived,
            count: archivedRegulationTeams.length,
            isPicked: showingArchived,
            icon: IconName.Archive,
            droppable: true,
          },
        ]
      : []),
  ];

  const newFolderButton = (
    <button
      type="button"
      onClick={() => setFolderDraft({ name: "" })}
      aria-label={t.teamFolders.newFolder}
      title={foldersCollapsed ? t.teamFolders.newFolder : undefined}
      className={cn(
        "flex shrink-0 items-center gap-2 rounded-lg py-2 text-sm font-medium whitespace-nowrap text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
        foldersCollapsed ? "justify-center px-0" : "px-3",
      )}
    >
      <Icon name={IconName.Add} size={18} />
      {!foldersCollapsed && t.teamFolders.newFolder}
    </button>
  );

  const movingTeam = movingTeamId ? teams.find((team) => team.id === movingTeamId) : undefined;

  /** Files the team being moved (the Move to folder dialog) and closes it. */
  function moveTo(folderId: string | null, folderName: string) {
    if (!movingTeam) return;
    teamFolders.moveTeam(movingTeam.id, folderId);
    toast.success(t.teamFolders.moved(movingTeam.name, folderName));
    setMovingTeamId(null);
  }

  return (
    <section className="flex flex-col gap-4">
      {/* Mobile: title + regulation on their own row, search (left) and add
          (right) below — mirrors OpponentsSection's mobile header. */}
      <div className="flex flex-col gap-3 md:hidden">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold whitespace-nowrap text-zinc-900">
            {t.myTeams.title}
          </h2>
          {regulationControl}
        </div>
        <div className="flex items-center gap-2">
          {searchToggleButton}
          {isSearchOpen && canSearch && (
            <SearchField
              query={searchQuery}
              onQueryChange={setSearchQuery}
              placeholder={t.myTeams.searchPlaceholder}
              ariaLabel={t.myTeams.searchLabel}
              onClose={toggleSearch}
              autoFocus
              className="min-w-0 flex-1"
            />
          )}
          <button
            type="button"
            onClick={createTeam}
            aria-label={showingBoxes ? t.boxes.create : t.myTeams.createTeam}
            title={showingBoxes ? t.boxes.create : t.myTeams.createTeam}
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-full bg-chrome-600 text-white hover:bg-chrome-700"
          >
            <Icon name={IconName.Add} size={20} />
          </button>
        </div>
      </div>

      {/* Desktop: title + regulation, then one toolbar row below. */}
      <div className="hidden items-center gap-3 md:flex">
        <h2 className="text-xl font-semibold text-zinc-900">{t.myTeams.title}</h2>
        {regulationControl}
      </div>

      {/* Desktop only — mobile has search and add in its header row above. The
          same columns as below: search across the list, Create team across the panel. */}
      <div
        className={cn(
          "hidden items-center gap-6 md:grid",
          foldersCollapsed
            ? "md:grid-cols-[minmax(0,1fr)_auto]"
            : "md:grid-cols-[minmax(0,1fr)_15rem]",
          isEmpty && "md:hidden",
        )}
      >
        <div className="min-w-0">
          {canSearch && (
            <SearchField
              query={searchQuery}
              onQueryChange={setSearchQuery}
              placeholder={t.myTeams.searchPlaceholder}
              ariaLabel={t.myTeams.searchLabel}
              className="w-full"
            />
          )}
        </div>
        <Button onClick={createTeam} className="w-full">
          {showingBoxes ? t.boxes.create : t.myTeams.createTeam}
        </Button>
      </div>

      {folderDraft && (
        <Modal onClose={() => setFolderDraft(null)} labelledBy="folder-name-title">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const name = folderDraft.name.trim();
              if (!name) return;
              if (folderDraft.id) teamFolders.renameFolder(folderDraft.id, name);
              else teamFolders.createFolder(name);
              setFolderDraft(null);
            }}
            className="flex flex-col gap-3"
          >
            <ModalTitle id="folder-name-title">
              {folderDraft.id ? t.teamFolders.renameTitle : t.teamFolders.newFolderTitle}
            </ModalTitle>
            <input
              value={folderDraft.name}
              onChange={(event) => setFolderDraft({ ...folderDraft, name: event.target.value })}
              placeholder={t.teamFolders.namePlaceholder}
              aria-label={t.teamFolders.name}
              maxLength={60}
              autoFocus
              className="w-full rounded-lg border border-zinc-300 bg-field p-2 text-sm text-zinc-900 focus:ring-2 focus:ring-zinc-400 focus:outline-none"
            />
            <div className="flex gap-2">
              <Button type="submit" disabled={!folderDraft.name.trim()}>
                {folderDraft.id ? t.common.save : t.teamFolders.create}
              </Button>
              <Button variant="outline" onClick={() => setFolderDraft(null)}>
                {t.common.cancel}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {movingTeam && (
        <Modal onClose={() => setMovingTeamId(null)} labelledBy="move-team-title">
          <div className="flex flex-col gap-3">
            <ModalTitle id="move-team-title">{t.teamFolders.moveTitle(movingTeam.name)}</ModalTitle>
            <ul className="flex flex-col gap-1">
              {[
                ...orderedFolders.map((folder) => ({ id: folder.id, name: folder.name })),
                { id: null, name: t.teamFolders.noFolder },
              ].map((option) => {
                const isCurrent = folderOf(teamFolders.folders, movingTeam.id) === option.id;
                return (
                  <li key={option.id ?? "none"}>
                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() => moveTo(option.id, option.name)}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-zinc-900 enabled:hover:bg-zinc-100 disabled:text-zinc-500"
                    >
                      <Icon
                        name={option.id ? IconName.Folder : IconName.Close}
                        size={16}
                        className="shrink-0 text-zinc-500"
                      />
                      <span className="min-w-0 flex-1 truncate">{option.name}</span>
                      {isCurrent && (
                        <span className="text-xs text-zinc-500">{t.teamFolders.current}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            {/* A new folder, with this team in it. */}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const input = event.currentTarget.elements.namedItem("folder") as HTMLInputElement;
                const name = input.value.trim();
                if (!name) return;
                moveTo(teamFolders.createFolder(name), name);
              }}
              className="flex gap-2 border-t border-zinc-200 pt-3"
            >
              <input
                name="folder"
                placeholder={t.teamFolders.namePlaceholder}
                aria-label={t.teamFolders.name}
                maxLength={60}
                className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-field p-2 text-sm text-zinc-900 focus:ring-2 focus:ring-zinc-400 focus:outline-none"
              />
              <Button type="submit" variant="outline" className="shrink-0">
                {t.teamFolders.newAndMove}
              </Button>
            </form>
            <Button variant="outline" onClick={() => setMovingTeamId(null)} className="self-start">
              {t.common.cancel}
            </Button>
          </div>
        </Modal>
      )}

      {confirmRemoveTeam && (
        <Modal onClose={() => setConfirmRemoveId(null)} labelledBy="confirm-remove-team-title">
          <ModalTitle id="confirm-remove-team-title" className="mb-2">
            {t.myTeams.confirmRemoveTitle(confirmRemoveTeam.name)}
          </ModalTitle>
          <ModalDescription>{t.myTeams.confirmRemoveBody}</ModalDescription>
          <div className="flex gap-2">
            <Button variant="danger" onClick={confirmRemove}>
              {isBox(confirmRemoveTeam) ? t.boxes.remove : t.myTeams.removeTeam}
            </Button>
            <Button variant="outline" onClick={() => setConfirmRemoveId(null)}>
              {t.common.cancel}
            </Button>
          </div>
        </Modal>
      )}

      {/* Phones: the folder panel as a dropdown above the list (the same
          Select as the regulation filter), the picked folder's ⋮ beside it. */}
      {!isLoading && !isEmpty && (
        <div className="flex items-center gap-1 md:hidden">
          <Select
            value={panelEntries.find((entry) => entry.isPicked)?.pick ?? ALL_TEAMS}
            onChange={(value) => {
              if (value === NEW_FOLDER) setFolderDraft({ name: "" });
              else pickFolder(value === ALL_TEAMS ? null : value);
            }}
            options={[
              ...panelEntries.map((entry) => ({
                value: entry.pick ?? ALL_TEAMS,
                label: `${entry.name} · ${entry.count}`,
              })),
              { value: NEW_FOLDER, label: `+ ${t.teamFolders.newFolder}` },
            ]}
            ariaLabel={t.teamFolders.folders}
            className="min-w-0 text-sm"
          />
          {openFolder && folderMenu(openFolder.id, openFolder.name)}
        </div>
      )}

      {/* The teams (left), and on desktop the folder panel (right). */}
      <div
        className={cn(
          "flex flex-col gap-6",
          !isEmpty &&
            cn(
              "md:grid md:items-start",
              foldersCollapsed
                ? "md:grid-cols-[minmax(0,1fr)_2.75rem]"
                : "md:grid-cols-[minmax(0,1fr)_15rem]",
            ),
        )}
      >
        <div className="min-w-0">
          {isLoading ? (
            <LoadingState />
          ) : tabTeams.length === 0 && !isFiltered ? (
            tab === "active" ? (
              <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 px-6 py-14 text-center">
                <h3 className="text-lg font-semibold text-zinc-900">
                  {regulationTeams.length === 0 ? t.myTeams.noTeams : t.myTeams.noActiveTeams}
                </h3>
                <p className="max-w-md text-sm text-zinc-600">
                  {regulationTeams.length === 0 ? t.myTeams.noTeamsBody : t.myTeams.allArchivedBody}
                </p>
                <Button onClick={createTeam}>{t.myTeams.createTeam}</Button>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-zinc-500">{t.myTeams.noArchived}</p>
            )
          ) : isSearching && visibleTeams.length === 0 ? (
            <p className="py-12 text-center text-sm text-zinc-500">
              {t.myTeams.noMatches(tab, searchQuery.trim())}
            </p>
          ) : showingBoxes && !isSearching && visibleTeams.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-zinc-300 px-4 py-6 text-center text-sm text-zinc-500">
              <p className="max-w-md">{t.boxes.empty}</p>
              <Button onClick={createTeam}>{t.boxes.create}</Button>
            </div>
          ) : visibleTeams.length === 0 && hiddenWip > 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-zinc-300 px-4 py-6 text-center text-sm text-zinc-500">
              {t.teamFolders.onlyWip(hiddenWip)}
              <Button variant="outline" onClick={() => pickFolder(WIP)}>
                {t.teamFolders.showWip}
              </Button>
            </div>
          ) : visibleTeams.length === 0 ? (
            <p className="rounded-lg border border-dashed border-zinc-300 px-4 py-6 text-center text-sm text-zinc-500">
              {openFolder ? t.teamFolders.empty : t.teamFolders.allFiled}
            </p>
          ) : (
            // Rounded by its first and last rows, not clipped — a row's ⋮ menu can open past the list.
            <ul className="flex flex-col">{visibleTeams.map(renderTeamRow)}</ul>
          )}
        </div>

        {!isLoading && !isEmpty && (
          <aside
            aria-label={t.teamFolders.folders}
            className="hidden flex-col gap-1 md:sticky md:top-4 md:flex"
          >
            {/* Collapses the panel to a rail of icons (remembered in this browser). */}
            <div
              className={cn(
                "flex items-center pb-1",
                foldersCollapsed ? "justify-center" : "justify-between pl-3",
              )}
            >
              {!foldersCollapsed && (
                <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
                  {t.teamFolders.folders}
                </h3>
              )}
              <IconButton
                variant="ghost"
                onClick={toggleFoldersCollapsed}
                aria-expanded={!foldersCollapsed}
                aria-label={foldersCollapsed ? t.teamFolders.expand : t.teamFolders.collapse}
                title={foldersCollapsed ? t.teamFolders.expand : t.teamFolders.collapse}
                className="h-7 w-7 text-zinc-500"
              >
                <Icon
                  name={foldersCollapsed ? IconName.ChevronLeft : IconName.ChevronRight}
                  size={18}
                />
              </IconButton>
            </div>
            <ul className="flex flex-col gap-0.5">{panelEntries.map(renderPanelEntry)}</ul>
            {newFolderButton}
          </aside>
        )}
      </div>
    </section>
  );
}
