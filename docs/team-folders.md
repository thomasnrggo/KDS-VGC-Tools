# My Teams folders

Status: **released** in 0.3.14 (2026-11-11).

Folders organize the My Teams page: create, rename, reorder and delete them, and file each team in
one (or none — "Unfiled").

## Decisions (2026-11-11)

| Question          | Decision                                                     |
| ----------------- | ------------------------------------------------------------ |
| Look              | Folders first, then unfiled teams; click a folder to open it |
| Depth             | One level, like Showdown's teambuilder folders               |
| Whose             | Yours alone — even a collaborative team is filed per member  |
| Deleting a folder | Its teams become unfiled; nothing else is deleted            |

## Data

`MyTeamFolders` (src/types/teamFolder.ts): `folders` (`id`, `name`, `sortOrder`) and
`placement` (team id → folder id), with `updatedAt`. It lives outside the teams, so collaborative
teams work the same way: this device's copy in IndexedDB's meta store, the account's in
`users/{uid}/meta/teamFolders` (`getTeamFolders` / `setTeamFolders` / `syncTeamFolders` in
src/lib/storage/db.ts). On sign-in the copy changed last wins; with none on the account, this
device's is uploaded. Edits go out right away (no rules change needed: `users/{uid}/**`).

Pure edits and grouping: src/lib/myTeamFolders.ts (tested). `useTeamFolders` keeps the latest
state in a ref so back-to-back changes (create a folder, then move a team into it) each build on
the last.

## UI (MyTeamsSection)

Tried first as collapsible sections, then as folders you open like a file browser; the user settled
on a folder panel beside the list (2026-11-11).

- **Desktop**: the teams on the left, a **Folders** panel on the right — All teams, each folder,
  No folder (once there are folders), each with its count, then **New folder**. Picking one shows
  just those teams (`/teams?folder=<id>` or `?folder=none`, so Back and returning from a team keep
  it). A folder's ⋮: Rename, Move up / down, Delete (its teams stay, in no folder).
- **Archived** (2026-11-13) replaced the Active / Archived tabs: the panel's last entry, shown
  once the regulation has archived teams (`?folder=archived`). Everything else shows active teams
  only; dropping a team on Archived archives it (not a collaborative one), and archived teams keep
  their folder for when they're unarchived.
- **Phones**: the panel is a `Select` dropdown above the list (each entry with its count, then
  "+ New folder", which opens the dialog instead of picking), with the picked folder's ⋮ beside it.
- **Move to folder** on every team row: pick a folder, No folder, or type a name to create one and
  move the team there.
- **Drag** a team onto a folder (or No folder) in the panel to file it there; dragging within the
  list only reorders.
- **Create team** with a folder picked files the new team in it (the Team Builder's `?folder=`,
  `fileNewTeam` in useTeamFolders).
- **Search** looks within what's picked. Counts are for the regulation shown; folders don't depend on it.

## Collaborative teams' order

A collaborative team is one shared doc, and your place for it in My Teams is yours, so it isn't
written there (`sortOrder` is a per-member field, see src/lib/collabTeam.ts). It's kept with your
folders instead: `MyTeamFolders.teamOrder` (team id → sortOrder). My Teams sorts by
`teamSortOrder`; a drag saves your own teams' new places on them and the collaborative ones'
in `teamOrder` (useMyTeams' `reorderTeams` returns those).
