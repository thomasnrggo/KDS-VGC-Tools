"use client";

import { useState } from "react";
import { Modal, ModalDescription, ModalTitle } from "../Modal";
import { Icon } from "../Icon";
import { IconName } from "@/enums";
import { Button } from "@/components/Button";
import { useMessages } from "@/hooks/useLanguage";

/** Where an opponent can go: My opponents (listId null), one of your lists, or a prep group. */
export type MoveTarget =
  | { kind: "personal"; listId: string | null; name: string }
  | { kind: "group"; groupId: string; name: string };

interface MoveToListDialogProps {
  label: string;
  targets: MoveTarget[];
  /** A rejection shows an error and keeps the dialog open. */
  onMove: (target: MoveTarget) => Promise<void>;
  onClose: () => void;
}

const targetKey = (target: MoveTarget) =>
  target.kind === "group" ? `group:${target.groupId}` : `list:${target.listId ?? ""}`;

/** Picks the list an opponent (with its variants and your plans) moves to (docs/opponent-lists.md). */
export function MoveToListDialog({ label, targets, onMove, onClose }: MoveToListDialogProps) {
  const t = useMessages();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function move(target: MoveTarget) {
    setBusy(targetKey(target));
    setError(null);
    try {
      await onMove(target);
    } catch (cause) {
      console.error("[opponent lists] move failed:", cause);
      setError(t.groups.actionFailed);
      setBusy(null);
    }
  }

  return (
    <Modal onClose={onClose} labelledBy="move-to-list-title">
      <ModalTitle id="move-to-list-title">{t.opponentLists.moveTitle(label)}</ModalTitle>
      <ModalDescription className="mb-3">{t.opponentLists.moveIntro}</ModalDescription>
      {targets.length === 0 ? (
        <p className="text-sm text-zinc-500">{t.opponentLists.noTargets}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-200 rounded-lg border border-zinc-200">
          {targets.map((target) => (
            <li key={targetKey(target)}>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void move(target)}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-zinc-800 hover:bg-zinc-100 disabled:opacity-50"
              >
                <Icon
                  name={
                    target.kind === "group"
                      ? IconName.Group
                      : target.listId
                        ? IconName.Folder
                        : IconName.Description
                  }
                  size={16}
                  className="shrink-0 text-zinc-500"
                />
                <span className="min-w-0 flex-1 truncate">{target.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}
      <Button variant="outline" onClick={onClose} className="mt-4">
        {t.common.cancel}
      </Button>
    </Modal>
  );
}
