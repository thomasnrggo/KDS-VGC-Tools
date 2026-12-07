# Opponent lists

Your own lists in the Matchup Planner, beside **My opponents** and your prep groups — private
(only you see them), no sign-in needed, synced to your account when signed in.

- **Data**: the lists themselves (`OpponentLists`: id, name, sortOrder) live with your other
  settings — IndexedDB's meta store, synced to `users/{uid}/meta/opponentLists`
  (`useOpponentLists`). Which list an opponent is in is on the opponent: `Opponent.listId`
  (absent: My opponents), so it syncs with the opponent.
- **Planner source**: `"personal"` (My opponents), `"list:<id>"` (`listSource`/`listIdOfSource`
  in usePlannerSource), or a group's id. `useOpponents({ listId })` scopes the personal
  opponents and their actions to one list, and new ones (added, imported, copied in) join it.
  Unscoped (`useOpponents()`, every other page), it's all of them.
- **Move to list…** (an opponent's ⋮, mains only — variants go along, plans too): between your
  own lists it just changes `listId` and puts it on top; to a group it's copied there and removed
  here; from a group it's copied to yours and removed from the group only when you may remove it
  (you added it, or you own the group) — otherwise it's a copy, and the toast says so.
- **Deleting a list** moves its opponents back to My opponents; nothing is deleted.
- A copy (`copyOpponent`) never carries `listId` — it joins the list it's added to.
