"use client";

import { useMemo, useState, type FormEvent } from "react";
import { parseTeamFolder } from "@/lib/teamFolder";
import type { TeamFolderEntry } from "@/types";
import { useMessages } from "@/hooks/useLanguage";
import { useIsPhone } from "@/hooks/useIsPhone";
import { Button } from "@/components/Button";
import { Modal, ModalActions, ModalDescription, ModalTitle } from "@/components/Modal";
import { Textarea } from "@/components/Textarea";

interface BulkImportFormProps {
  onImport: (entries: TeamFolderEntry[]) => void;
  onCancel: () => void;
}

/** Mass import: a dialog that adds every team of a pasted Showdown folder export as an opponent. */
export function BulkImportForm({ onImport, onCancel }: BulkImportFormProps) {
  const t = useMessages();
  const isPhone = useIsPhone();
  const [value, setValue] = useState("");
  const entries = useMemo(() => parseTeamFolder(value), [value]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (entries.length === 0) return;
    onImport(entries);
  }

  return (
    <Modal onClose={onCancel} labelledBy="bulk-import-title" size="wide" fullScreenOnPhone>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <ModalTitle id="bulk-import-title">{t.opponents.massImport}</ModalTitle>
        <ModalDescription>
          {t.bulkImport.introBefore}
          <code className="text-xs">=== [format] Name ===</code>
          {t.bulkImport.introAfter}
        </ModalDescription>
        <Textarea
          value={value}
          onChange={(event) => setValue(event.target.value)}
          rows={14}
          autoFocus={!isPhone}
          placeholder={t.bulkImport.placeholder}
          aria-label={t.bulkImport.label}
          className="min-h-0 flex-1"
        />
        {/* A big folder's names scroll, so the buttons stay in view. */}
        <p role="status" className="mt-3 max-h-24 shrink-0 overflow-y-auto text-sm text-zinc-500">
          {entries.length === 0
            ? t.bulkImport.noneDetected
            : t.bulkImport.found(entries.length, entries.map((entry) => entry.label).join(", "))}
        </p>
        <ModalActions>
          <Button
            type="submit"
            disabled={entries.length === 0}
            className="disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t.bulkImport.importButton(entries.length)}
          </Button>
          <Button variant="outline" onClick={onCancel}>
            {t.common.cancel}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
