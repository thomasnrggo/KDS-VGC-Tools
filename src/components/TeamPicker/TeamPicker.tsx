"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Popover } from "@base-ui/react/popover";
import type { Team } from "@/types";
import { PokemonSprite } from "../PokemonSprite";
import { ItemIcon } from "../ItemIcon";
import { Icon } from "../Icon";
import { IconName } from "@/enums";
import { useMessages } from "@/hooks/useLanguage";
import { cn } from "@/lib/utils";

interface TeamPickerProps {
  teams: Team[];
  activeTeamId: string | null;
  /** Only teams tagged for it are offered; the active one stays even when it isn't (flagged). */
  regulationId: string;
  onSelect: (id: string) => void;
}

/**
 * The team you plan with, in the Matchup Planner's toolbar: its six
 * Pokémon, opening a list of your teams for the page's regulation.
 */
export function TeamPicker({ teams, activeTeamId, regulationId, onSelect }: TeamPickerProps) {
  const t = useMessages();
  const [open, setOpen] = useState(false);
  // Closes when the page scrolls: kept open, it would stay pinned to the
  // screen's top over the header while its button scrolls away under it.
  // (The page's scroll only — the list's own scroll doesn't reach window.)
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, { passive: true });
    return () => window.removeEventListener("scroll", close);
  }, [open]);
  const activeTeam = teams.find((team) => team.id === activeTeamId) ?? null;
  const offered = teams.filter((team) => team.regulationIds.includes(regulationId));
  const mismatched = activeTeam !== null && !activeTeam.regulationIds.includes(regulationId);
  if (teams.length === 0) return null;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={activeTeam ? t.header.switchTeamCurrent(activeTeam.name) : t.header.selectTeam}
        title={activeTeam ? t.header.switchTeamCurrent(activeTeam.name) : t.header.selectTeam}
        className="flex h-11 items-center gap-1.5 rounded-full border border-zinc-300 bg-raised py-0.5 pr-2 pl-1.5 shadow-sm transition-colors hover:border-zinc-400 data-[popup-open]:border-zinc-600"
      >
        {mismatched && (
          <span
            title={t.header.regulationMismatch(activeTeam.name)}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white"
          >
            <Icon name={IconName.Warning} size={13} />
          </span>
        )}
        {activeTeam ? (
          <span className="flex gap-0.5">
            {activeTeam.pokemon.map((mon, index) => (
              <span key={index} className="relative h-9 w-9 shrink-0">
                <PokemonSprite species={mon.species} fill icon />
                {mon.item && (
                  <span className="absolute -right-0.5 -bottom-0.5">
                    <ItemIcon item={mon.item} size={14} />
                  </span>
                )}
              </span>
            ))}
          </span>
        ) : (
          <span className="px-1.5 text-sm text-zinc-700">{t.header.selectTeam}</span>
        )}
        <Icon name={IconName.ExpandMore} size={18} className="text-zinc-500" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={16}
          className="z-50"
        >
          <Popover.Popup className="flex max-h-[min(32rem,70vh)] w-[22rem] flex-col overflow-hidden rounded-lg border border-zinc-200 bg-raised shadow-lg outline-none">
            <div role="listbox" aria-label={t.header.selectTeam} className="overflow-y-auto py-1">
              {offered.length === 0 ? (
                <p className="px-3 py-2 text-sm text-zinc-500">{t.header.noTeamsForRegulation}</p>
              ) : (
                offered.map((team) => {
                  const isSelected = team.id === activeTeamId;
                  return (
                    <button
                      key={team.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onSelect(team.id);
                        setOpen(false);
                      }}
                      className={cn(
                        "flex w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-zinc-100",
                        isSelected && "bg-zinc-100",
                      )}
                    >
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
                        <span className="truncate">{team.name}</span>
                        {isSelected && (
                          <Icon
                            name={IconName.Check}
                            size={16}
                            className="shrink-0 text-zinc-600"
                          />
                        )}
                      </span>
                      <span className="flex">
                        {team.pokemon.map((mon, index) => (
                          <span key={index} className="relative h-12 w-12 shrink-0">
                            <PokemonSprite species={mon.species} fill icon />
                          </span>
                        ))}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
            <Link
              href="/teams"
              className="flex items-center gap-2 border-t border-zinc-200 px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-100"
            >
              <Icon name={IconName.Edit} size={16} />
              {t.header.manageTeams}
            </Link>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
