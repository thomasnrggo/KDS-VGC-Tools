"use client";

import { use, useState } from "react";
import { useMyTeams } from "@/hooks/useMyTeams";
import { isTeamWip } from "@/lib/team";
import { useAuth } from "@/hooks/useAuth";
import { useOpponents } from "@/hooks/useOpponents";
import { useGroups } from "@/hooks/useGroups";
import { useGroupOpponents } from "@/hooks/useGroupOpponents";
import { useMessages } from "@/hooks/useLanguage";
import {
  listIdOfSource,
  listSource,
  setPlannerSource,
  usePlannerSource,
} from "@/hooks/usePlannerSource";
import { useOpponentLists } from "@/hooks/useOpponentLists";
import { withListId } from "@/hooks/useOpponentActions";
import {
  ListBar,
  ListNameDialog,
  MoveToListDialog,
  type MoveTarget,
} from "@/components/OpponentLists";
import { MyTeamHeader } from "@/components/MyTeamHeader";
import { TeamPicker } from "@/components/TeamPicker";
import { OpponentsSection } from "@/components/OpponentsSection";
import {
  AddFromListDialog,
  CopyToGroupDialog,
  CreateGroupDialog,
  GroupBar,
  PlannerSourcePicker,
} from "@/components/PrepGroups";
import { toast } from "@/components/Toast";
import { IconName } from "@/enums";
import { saveGroupOpponent, saveGroupPlan } from "@/lib/firebase";
import {
  copyOpponent,
  copyOpponentToRegulation,
  copyOpponentsInto,
  nextRegulationId,
  splitGroupOpponent,
} from "@/lib/groupOpponents";
import { generateId } from "@/lib/id";
import { REGULATIONS } from "@/data/regulations";
import type { Opponent, PrepGroup } from "@/types";
import { LoadingState } from "@/components/LoadingState";

interface MatchupPlannerProps {
  /** ?regulation= — the one to open on (coming back from an opponent's Team Builder). */
  searchParams: Promise<{ regulation?: string }>;
}

export default function MatchupPlanner({ searchParams }: MatchupPlannerProps) {
  const { regulation: initialRegulationId } = use(searchParams);
  const t = useMessages();
  const {
    activeTeams: allActiveTeams,
    activeTeam: currentTeam,
    isLoading,
    addTeam,
    editTeam,
    removeTeam,
    setActiveTeamId,
  } = useMyTeams();
  const { user, isLoading: isAuthLoading, signInWithGoogle, signOut } = useAuth();
  const [pickedRegulationId, setSelectedRegulationId] = useState(
    () =>
      REGULATIONS.find((regulation) => regulation.id === initialRegulationId)?.id ??
      REGULATIONS[0]?.id ??
      "",
  );

  // Which opponent list is open: My opponents, one of your own lists
  // (docs/opponent-lists.md), or one of your prep groups (docs/prep-groups.md).
  // Your own and the group's stay loaded so copying between them is instant;
  // a group you've left (or a list you deleted) falls back to My opponents.
  const groupsApi = useGroups();
  const source = usePlannerSource();
  const opponentLists = useOpponentLists();
  const openList = opponentLists.lists.find((list) => list.id === listIdOfSource(source)) ?? null;
  // Your own opponents — the open list's (My opponents while a group is open).
  const personal = useOpponents({ listId: openList?.id ?? null });
  const [listDialog, setListDialog] = useState<"new" | "rename" | null>(null);
  const [movingOpponent, setMovingOpponent] = useState<Opponent | null>(null);
  // Only prep groups: a collaborative team's matchups live on its own page.
  const group = groupsApi.prepGroups.find((g) => g.id === source) ?? null;
  // The saved list is a prep group, but whether it's still yours isn't known
  // yet (sign-in or your groups still loading). Showing your own list meanwhile
  // made the page swap lists a moment later, so it waits instead.
  const isResolvingSource =
    source !== "personal" &&
    !group &&
    !openList &&
    (listIdOfSource(source) ? opponentLists.isLoading : isAuthLoading || groupsApi.isLoading);
  const groupList = useGroupOpponents(group);
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [copyingOpponent, setCopyingOpponent] = useState<Opponent | null>(null);
  const [isAddingFromList, setIsAddingFromList] = useState(false);

  // A group belongs to one regulation, so it drives the filter while open.
  const selectedRegulationId = group ? group.regulationId : pickedRegulationId;

  // Planning is for finished teams: one still under construction (isTeamWip)
  // isn't offered, and when it's your current team the planner uses your
  // first finished one (this regulation's first) without changing it elsewhere.
  const activeTeams = allActiveTeams.filter((team) => !isTeamWip(team));
  const activeTeam =
    currentTeam && !isTeamWip(currentTeam)
      ? currentTeam
      : (activeTeams.find((team) => team.regulationIds.includes(selectedRegulationId)) ??
        activeTeams[0] ??
        null);
  const activeTeamId = activeTeam?.id ?? null;

  // The active team is never auto-swapped just because the regulation filter
  // changed (see MyTeamHeader) — but Lead/Back picking is blocked whenever it
  // doesn't match, rather than letting you build a plan against a team that
  // isn't actually legal for the regulation you're viewing.
  const activeTeamMatchesRegulation = activeTeam
    ? activeTeam.regulationIds.includes(selectedRegulationId)
    : false;

  async function createGroup(name: string, regulationId: string) {
    const created = await groupsApi.createGroup(name, regulationId);
    if (created) setPlannerSource(created.id);
    setIsCreatingGroup(false);
  }

  async function copyToGroup(opponent: Opponent, target: PrepGroup) {
    if (!user) return;
    const copy = copyOpponent(opponent, generateId(), {
      uid: user.uid,
      name: user.displayName ?? undefined,
    });
    const { shared, plan } = splitGroupOpponent(copy, target.id);
    await saveGroupOpponent(target.id, shared);
    if (Object.keys(plan.plansByTeamId).length > 0) await saveGroupPlan(user.uid, plan);
    toast.success(t.groups.copiedToGroup(opponent.label, target.name));
    setCopyingOpponent(null);
  }

  // Copies teams from another list (your own or a group's) into the open one.
  function addFromList(opponents: Opponent[]) {
    const target = group ? groupList : personal;
    const inRegulation = target.opponents.filter((o) => o.regulationId === selectedRegulationId);
    target.addOpponents(
      copyOpponentsInto(
        opponents,
        inRegulation,
        generateId,
        group && user ? { uid: user.uid, name: user.displayName ?? undefined } : undefined,
      ),
    );
    toast.success(t.groups.addFrom.added(opponents.length, currentListName));
    setIsAddingFromList(false);
  }

  // The regulation after the one shown — your opponents can be copied there
  // (a new season's prep starts from the last one's); a group is one regulation.
  const nextRegulation = group
    ? null
    : (REGULATIONS.find(
        (regulation) => regulation.id === nextRegulationId(REGULATIONS, selectedRegulationId),
      ) ?? null);

  /** Copies an opponent (and its variants) to the next regulation, keeping it in this one. */
  function copyToNextRegulation(opponent: Opponent) {
    if (!nextRegulation) return;
    const copies = copyOpponentToRegulation(
      opponent,
      personal.opponents,
      nextRegulation.id,
      generateId,
    );
    const name = t.common.regulationLabel(nextRegulation.label);
    if (copies.length === 0) {
      toast.info(t.opponents.alreadyInRegulation(opponent.label, name));
      return;
    }
    personal.addOpponents(copies);
    toast.success(t.opponents.copiedToRegulation(opponent.label, name));
  }

  const currentListName = group ? group.name : openList ? openList.name : t.groups.myOpponents;

  /** Where the open list's opponents can move: My opponents, your lists, your groups (same regulation). */
  function moveTargets(opponent: Opponent): MoveTarget[] {
    const personalTargets: MoveTarget[] = [
      { kind: "personal", listId: null, name: t.groups.myOpponents } as MoveTarget,
      ...opponentLists.lists.map((list): MoveTarget => ({
        kind: "personal",
        listId: list.id,
        name: list.name,
      })),
    ].filter(
      (target) => group || target.kind !== "personal" || target.listId !== (openList?.id ?? null),
    );
    const groupTargets: MoveTarget[] = user
      ? groupsApi.activeGroups
          .filter((g) => g.id !== group?.id && g.regulationId === opponent.regulationId)
          .map((g) => ({ kind: "group", groupId: g.id, name: g.name }))
      : [];
    return [...personalTargets, ...groupTargets];
  }

  /**
   * Moves an opponent — with its variants and your plans — to another list:
   * between your own lists it just changes list; to or from a prep group it's
   * copied there and removed here (from a group only when you may remove it —
   * else it's a copy, and says so).
   */
  async function moveOpponentTo(opponent: Opponent, target: MoveTarget) {
    const from = group ? groupList : personal;
    const family = [opponent, ...from.opponents.filter((o) => o.variantOf === opponent.id)];
    const ids = family.map((o) => o.id);
    if (target.kind === "personal") {
      if (!group) {
        // Your own list to your own list: the same opponents, another list.
        const top = Math.max(
          0,
          ...personal.allOpponents
            .filter((o) => (o.listId ?? null) === target.listId)
            .map((o) => o.sortOrder),
        );
        family.forEach((o, index) =>
          personal.updateOpponent(o.id, (current) => ({
            ...withListId(current, target.listId),
            // A main goes on top of its new list; variants keep their order.
            sortOrder: o.variantOf ? current.sortOrder : top + family.length - index,
          })),
        );
      } else {
        const inTarget = personal.allOpponents.filter(
          (o) => (o.listId ?? null) === target.listId && o.regulationId === opponent.regulationId,
        );
        personal.addOpponents(
          copyOpponentsInto(family, inTarget, generateId).map((copy) =>
            withListId(copy, target.listId),
          ),
        );
      }
    } else {
      if (!user) return;
      const by = { uid: user.uid, name: user.displayName ?? undefined };
      for (const copy of copyOpponentsInto(family, [], generateId, by)) {
        const { shared, plan } = splitGroupOpponent(copy, target.groupId);
        await saveGroupOpponent(target.groupId, shared);
        if (Object.keys(plan.plansByTeamId).length > 0) await saveGroupPlan(user.uid, plan);
      }
    }
    // Your own list to your own list was a move already; otherwise it leaves here.
    if (group || target.kind === "group") {
      if (group && !family.every((o) => groupList.canRemove(o))) {
        toast.success(t.opponentLists.copiedOnly(opponent.label, target.name));
        setMovingOpponent(null);
        return;
      }
      from.removeOpponents(ids);
    }
    toast.success(t.opponentLists.moved(opponent.label, target.name));
    setMovingOpponent(null);
  }

  /** Deletes the open list; its opponents go back to My opponents. */
  function deleteOpenList() {
    if (!openList) return;
    for (const opponent of personal.allOpponents) {
      if (opponent.listId === openList.id) {
        personal.updateOpponent(opponent.id, (current) => withListId(current, null));
      }
    }
    opponentLists.deleteList(openList.id);
    setPlannerSource("personal");
    toast.success(t.opponentLists.deleted(openList.name));
  }

  function copyToMine(opponent: Opponent) {
    personal.addOpponents([copyOpponent(opponent, generateId())]);
    toast.success(t.groups.copiedToMine(opponent.label));
  }

  const title = (
    <PlannerSourcePicker
      source={group ? group.id : source}
      lists={opponentLists.lists}
      onCreateList={() => setListDialog("new")}
      activeGroups={groupsApi.activeGroups}
      archivedGroups={groupsApi.archivedGroups}
      isSignedIn={!!user}
      onSelect={setPlannerSource}
      onCreateGroup={() => setIsCreatingGroup(true)}
      onSignIn={signInWithGoogle}
    />
  );

  const banner = openList ? (
    <ListBar onRename={() => setListDialog("rename")} onDelete={deleteOpenList} />
  ) : group && user ? (
    <>
      <GroupBar
        group={group}
        uid={user.uid}
        onRename={(name) => groupsApi.renameGroup(group, name)}
        onSetArchived={(archived) => groupsApi.setArchived(group, archived)}
        onResetInvite={() => groupsApi.resetInvite(group)}
        onRemoveMember={(memberUid) => groupsApi.removeMember(group, memberUid)}
        onLeave={async () => {
          await groupsApi.leaveGroup(group);
          setPlannerSource("personal");
        }}
      />
      {groupList.error && (
        <p role="alert" className="text-sm text-red-600">
          {t.groups.loadFailed}
        </p>
      )}
    </>
  ) : null;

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
        currentPage="matchup-planner"
        selectedRegulationId={selectedRegulationId}
        authUser={user}
        isAuthLoading={isAuthLoading}
        onSignIn={signInWithGoogle}
        onSignOut={signOut}
      />
      <div className="flex w-full flex-col gap-6 px-3 py-4 sm:p-6">
        {isResolvingSource ? (
          <LoadingState />
        ) : (
          <OpponentsSection
            // Remount per list, so view state (expanded variants, search,
            // dialogs) doesn't carry over between your list and a group.
            key={group ? group.id : (openList?.id ?? "personal")}
            source={group ? groupList : personal}
            title={title}
            teamPicker={
              <TeamPicker
                teams={activeTeams}
                activeTeamId={activeTeamId}
                regulationId={selectedRegulationId}
                onSelect={setActiveTeamId}
              />
            }
            banner={banner}
            regulationLocked={!!group}
            // A group's rosters are shared, but each member's private plans
            // save positions in them that nobody else can update.
            canReorderPokemon={!group}
            // Editing a roster can move or remove Pokémon, so the same goes for the builder.
            addHref={group ? undefined : `/matchup-planner/new?regulation=${selectedRegulationId}`}
            editHref={group ? undefined : (opponent) => `/matchup-planner/${opponent.id}/edit`}
            canClearAll={!group || group.ownerUid === user?.uid}
            // Needs a prep group somewhere to copy from or to — so signed in.
            onAddFromList={user ? () => setIsAddingFromList(true) : undefined}
            // The matchup page, for your active team — back to the planner, and
            // through ?groupId= for a prep group's opponent (like the calculator).
            matchupHref={(opponent) =>
              activeTeamId
                ? `/teams/${activeTeamId}/matchups/${opponent.id}?from=planner${group ? `&groupId=${group.id}` : ""}`
                : undefined
            }
            // The calculator finds a group's opponent through ?groupId=.
            calcHref={(opponent) =>
              group
                ? `/damage-calc?groupId=${group.id}&opponentId=${opponent.id}`
                : `/damage-calc?opponentId=${opponent.id}`
            }
            cardActions={(opponent) => [
              // A main only: its variants go with it.
              ...(!opponent.variantOf
                ? [
                    {
                      label: t.opponentLists.moveTo,
                      icon: IconName.Folder,
                      onClick: () => setMovingOpponent(opponent),
                    },
                  ]
                : []),
              ...(group
                ? [
                    {
                      label: t.groups.copyToMine,
                      icon: IconName.ContentCopy,
                      onClick: () => copyToMine(opponent),
                    },
                  ]
                : [
                    // A main only: its variants come along.
                    ...(nextRegulation && !opponent.variantOf
                      ? [
                          {
                            label: t.opponents.copyToRegulation(
                              t.common.regulationLabel(nextRegulation.label),
                            ),
                            icon: IconName.ArrowUpward,
                            onClick: () => copyToNextRegulation(opponent),
                          },
                        ]
                      : []),
                    ...(groupsApi.activeGroups.length > 0
                      ? [
                          {
                            label: t.groups.copyToGroup,
                            icon: IconName.Group,
                            onClick: () => setCopyingOpponent(opponent),
                          },
                        ]
                      : []),
                  ]),
            ]}
            myTeamPokemon={activeTeam?.pokemon ?? []}
            activeTeamId={activeTeamId}
            activeTeamMatchesRegulation={activeTeamMatchesRegulation}
            selectedRegulationId={selectedRegulationId}
            setSelectedRegulationId={setSelectedRegulationId}
          />
        )}
      </div>

      {isCreatingGroup && (
        <CreateGroupDialog
          defaultRegulationId={selectedRegulationId}
          onCreate={createGroup}
          onClose={() => setIsCreatingGroup(false)}
        />
      )}
      {isAddingFromList && (
        <AddFromListDialog
          targetName={currentListName}
          regulationId={selectedRegulationId}
          targetOpponents={(group ? groupList : personal).opponents.filter(
            (o) => o.regulationId === selectedRegulationId,
          )}
          // Your own opponents outside the open list (all of them, from a group).
          myOpponents={
            group || openList
              ? personal.allOpponents.filter((o) => group || o.listId !== openList?.id)
              : undefined
          }
          groups={groupsApi.prepGroups.filter(
            (g) => g.id !== group?.id && g.regulationId === selectedRegulationId,
          )}
          onAdd={addFromList}
          onClose={() => setIsAddingFromList(false)}
        />
      )}
      {listDialog && (
        <ListNameDialog
          initialName={listDialog === "rename" ? openList?.name : undefined}
          onSubmit={(name) => {
            if (listDialog === "rename" && openList) {
              opponentLists.renameList(openList.id, name);
            } else {
              setPlannerSource(listSource(opponentLists.createList(name)));
            }
            setListDialog(null);
          }}
          onClose={() => setListDialog(null)}
        />
      )}
      {movingOpponent && (
        <MoveToListDialog
          label={movingOpponent.label}
          targets={moveTargets(movingOpponent)}
          onMove={(target) => moveOpponentTo(movingOpponent, target)}
          onClose={() => setMovingOpponent(null)}
        />
      )}
      {copyingOpponent && (
        <CopyToGroupDialog
          opponent={copyingOpponent}
          groups={groupsApi.activeGroups.filter(
            (g) => g.regulationId === copyingOpponent.regulationId,
          )}
          onCopy={(target) => copyToGroup(copyingOpponent, target)}
          onClose={() => setCopyingOpponent(null)}
        />
      )}
    </div>
  );
}
