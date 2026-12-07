"use client";

import { RowActionsMenu } from "../RowActionsMenu";
import { IconName } from "@/enums";
import { useMessages } from "@/hooks/useLanguage";

interface ListBarProps {
  onRename: () => void;
  /** Deletes the list; its opponents go back to My opponents. */
  onDelete: () => void;
}

/** Above one of your own lists in the Matchup Planner: what it is, and its rename/delete. */
export function ListBar({ onRename, onDelete }: ListBarProps) {
  const t = useMessages();
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
      <span className="truncate text-sm text-zinc-600">{t.opponentLists.privateHint}</span>
      <RowActionsMenu
        label={t.opponentLists.options}
        extraActions={[
          { label: t.opponentLists.rename, icon: IconName.Edit, onClick: onRename },
          { label: t.opponentLists.delete, icon: IconName.Delete, onClick: onDelete },
        ]}
      />
    </div>
  );
}
