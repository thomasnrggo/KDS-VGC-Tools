"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "../Modal";
import { Button } from "@/components/Button";
import { useMessages } from "@/hooks/useLanguage";

interface ListNameDialogProps {
  /** The name to start from — a rename; absent for a new list. */
  initialName?: string;
  onSubmit: (name: string) => void;
  onClose: () => void;
}

/** Names one of your own opponent lists — a new one, or a rename (docs/opponent-lists.md). */
export function ListNameDialog({ initialName, onSubmit, onClose }: ListNameDialogProps) {
  const t = useMessages();
  const [name, setName] = useState(initialName ?? "");
  const isRename = initialName !== undefined;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    onSubmit(name.trim());
  }

  return (
    <Modal onClose={onClose} labelledBy="opponent-list-name-title">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <h2 id="opponent-list-name-title" className="text-lg font-semibold text-zinc-900">
          {isRename ? t.opponentLists.renameTitle : t.opponentLists.newTitle}
        </h2>
        {!isRename && <p className="text-sm text-zinc-600">{t.opponentLists.newIntro}</p>}
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-label={t.opponentLists.name}
          placeholder={t.opponentLists.namePlaceholder}
          maxLength={60}
          autoFocus
          className="w-full rounded-lg border border-zinc-300 bg-zinc-50 p-2 text-sm text-zinc-900 focus:ring-2 focus:ring-zinc-400 focus:outline-none"
        />
        <div className="flex gap-2">
          <Button type="submit" disabled={!name.trim()}>
            {isRename ? t.common.save : t.opponentLists.create}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t.common.cancel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
