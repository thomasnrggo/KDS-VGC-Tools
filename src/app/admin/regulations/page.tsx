"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { Button, TextAction, TogglePill } from "@/components/Button";
import { ItemIcon } from "@/components/ItemIcon";
import { PokemonSprite } from "@/components/PokemonSprite";
import { Select } from "@/components/Select";
import { toast } from "@/components/Toast";
import { REGULATIONS, type Regulation } from "@/data/regulations";
import speciesData from "@/data/species.json";
import itemsData from "@/data/items.json";
import {
  deleteRegulation,
  getRegulationConfig,
  saveRegulation,
  setCurrentRegulation,
} from "@/lib/firebase";
import {
  applyRegulationConfig,
  regulationIdFor,
  type RegulationConfig,
  type RegulationConfigEntry,
} from "@/lib/regulationConfig";
import { foldForSearch } from "@/lib/pokemonMatchesQuery";
import { formatSpeciesDisplayName } from "@/lib/species/formatSpeciesDisplayName";
import { normalizeSpeciesKey } from "@/lib/species/normalize";
import { cn } from "@/lib/utils";

const ITEMS = itemsData as Record<string, { name: string; shortDesc?: string }>;
/** Search results listed at once. */
const MAX_RESULTS = 12;

/** Each Mega Stone's species (species.json key), from its own description ("If held by a Heatran, … Mega Evolve"). */
const STONE_SPECIES = new Map<string, string>();
for (const item of Object.values(ITEMS)) {
  const match = item.shortDesc?.match(/If held by an? (.+?), this item allows it to Mega Evolve/);
  if (match) STONE_SPECIES.set(item.name, normalizeSpeciesKey(match[1]));
}
/** Held items and Berries — everything but Mega Stones. */
const HELD_ITEMS = Object.values(ITEMS)
  .map((item) => item.name)
  .filter((name) => !STONE_SPECIES.has(name))
  .sort();
/** Pokémon a regulation can list: species.json keys but Mega forms (a Mega comes from its stone). */
const SPECIES_KEYS = Object.keys(speciesData).filter((key) => !/-mega(-|$)/.test(key));

/** A Pokémon's Mega Stones in the data (most have none, Charizard two). */
function stonesFor(speciesKey: string): string[] {
  const base = speciesKey.split("-")[0];
  return [...STONE_SPECIES.entries()]
    .filter(([, species]) => species === speciesKey || species === base)
    .map(([stone]) => stone);
}

/** A regulation's contents, to copy into a new one. */
function contentsOf(regulation: Regulation) {
  const megaStones: Record<string, string[]> = {};
  for (const key of regulation.speciesKeys) {
    const stones = regulation.megaStoneItemsForSpecies(key);
    if (stones.length > 0) megaStones[key] = stones;
  }
  return { speciesKeys: [...regulation.speciesKeys], items: [...regulation.items], megaStones };
}

const statusLabel = { current: "Current", past: "Released", draft: "Draft" } as const;

/**
 * Admin → Regulations: prepares a new regulation before it starts — a copy
 * of one to begin with (the current one, usually), then its legal Pokémon,
 * held items and Mega Stones — as a draft only staff see, and makes it the
 * current one on the day. Saved to appConfig/regulations (see
 * src/lib/regulationConfig.ts); the site picks changes up within ~10
 * minutes (the pages' cache), this page right away. Regulations in code
 * (M-A, M-B, M-C) can be made current but not edited here. Admin-only,
 * English-only like the other admin pages.
 */
export default function AdminRegulationsPage() {
  const { user, isLoading: isAuthLoading, signInWithGoogle } = useAuth();
  const { isAdmin, isLoading: roleLoading } = useIsAdmin();
  const [config, setConfig] = useState<RegulationConfig | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<RegulationConfigEntry | null>(null);
  const [newLabel, setNewLabel] = useState("");
  const [copyFrom, setCopyFrom] = useState(REGULATIONS[0]?.id ?? "");
  const [speciesQuery, setSpeciesQuery] = useState("");
  const [itemQuery, setItemQuery] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    getRegulationConfig()
      .then((loaded) => {
        if (cancelled) return;
        setConfig(loaded);
        applyRegulationConfig(loaded);
      })
      .catch((error) => {
        console.error("[admin/regulations] load failed:", error);
        toast.error("Couldn't load the regulation settings.");
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  function update(next: RegulationConfig) {
    setConfig(next);
    applyRegulationConfig(next);
  }

  async function create() {
    const label = newLabel.trim();
    const id = regulationIdFor(label);
    const source = REGULATIONS.find((regulation) => regulation.id === copyFrom);
    if (!label || !id || !source) return;
    if (REGULATIONS.some((regulation) => regulation.id === id)) {
      toast.error(`${label} already exists.`);
      return;
    }
    const now = new Date().toISOString();
    const entry: RegulationConfigEntry = {
      id,
      label,
      status: "draft",
      basedOn: source.id,
      createdAt: now,
      updatedAt: now,
      ...contentsOf(source),
    };
    setIsSaving(true);
    try {
      await saveRegulation(entry);
      update({ ...config, regulations: { ...config?.regulations, [id]: entry } });
      setSelected(id);
      setDraft(entry);
      setNewLabel("");
      toast.success(`${label} created as a draft, copied from ${source.label}`);
    } catch (error) {
      console.error("[admin/regulations] create failed:", error);
      toast.error("Couldn't save that.");
    } finally {
      setIsSaving(false);
    }
  }

  async function save(entry: RegulationConfigEntry, message: string) {
    const next = { ...entry, updatedAt: new Date().toISOString() };
    setIsSaving(true);
    try {
      await saveRegulation(next);
      update({ ...config, regulations: { ...config?.regulations, [next.id]: next } });
      setDraft(next);
      toast.success(message);
    } catch (error) {
      console.error("[admin/regulations] save failed:", error);
      toast.error("Couldn't save that.");
    } finally {
      setIsSaving(false);
    }
  }

  async function makeCurrent(regulation: Regulation) {
    setIsSaving(true);
    try {
      const entry = config?.regulations?.[regulation.id];
      // A draft made current is released.
      if (entry && entry.status === "draft") {
        await saveRegulation({ ...entry, status: "past", updatedAt: new Date().toISOString() });
      }
      await setCurrentRegulation(regulation.id);
      update({
        ...config,
        currentId: regulation.id,
        regulations:
          entry && entry.status === "draft"
            ? { ...config?.regulations, [regulation.id]: { ...entry, status: "past" } }
            : config?.regulations,
      });
      toast.success(`${regulation.label} is now the current regulation`);
    } catch (error) {
      console.error("[admin/regulations] make current failed:", error);
      toast.error("Couldn't save that.");
    } finally {
      setIsSaving(false);
    }
  }

  async function remove(entry: RegulationConfigEntry) {
    if (config?.currentId === entry.id) {
      toast.error("Make another regulation current first.");
      return;
    }
    setIsSaving(true);
    try {
      await deleteRegulation(entry.id);
      const rest = { ...config?.regulations };
      delete rest[entry.id];
      update({ ...config, regulations: rest });
      setSelected(null);
      setDraft(null);
      toast.success(`${entry.label} deleted`);
    } catch (error) {
      console.error("[admin/regulations] delete failed:", error);
      toast.error("Couldn't delete it.");
    } finally {
      setIsSaving(false);
    }
  }

  if (isAuthLoading) return null;
  if (!user) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-zinc-700">Sign in to continue.</p>
        <Button onClick={signInWithGoogle}>Sign in with Google</Button>
      </div>
    );
  }
  if (roleLoading) return null;
  if (!isAdmin) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="text-lg font-semibold text-zinc-900">Not authorized</p>
        <p className="text-sm text-zinc-600">This page is only available to admins.</p>
        <Link href="/admin" className="text-sm font-medium text-zinc-600 hover:underline">
          ← Back to the admin portal
        </Link>
      </div>
    );
  }
  if (!config) return <p className="p-6 text-sm text-zinc-500">Loading…</p>;

  const editing = draft && draft.id === selected ? draft : null;
  const source = editing?.basedOn
    ? REGULATIONS.find((regulation) => regulation.id === editing.basedOn)
    : undefined;
  const foldedSpecies = foldForSearch(speciesQuery.trim());
  const speciesResults =
    editing && foldedSpecies
      ? SPECIES_KEYS.filter(
          (key) =>
            !editing.speciesKeys.includes(key) &&
            foldForSearch(formatSpeciesDisplayName(key)).includes(foldedSpecies),
        ).slice(0, MAX_RESULTS)
      : [];
  const foldedItem = foldForSearch(itemQuery.trim());
  const itemResults =
    editing && foldedItem
      ? HELD_ITEMS.filter(
          (name) => !editing.items.includes(name) && foldForSearch(name).includes(foldedItem),
        ).slice(0, MAX_RESULTS)
      : [];
  const sortedSpecies = editing
    ? [...editing.speciesKeys].sort((a, b) =>
        formatSpeciesDisplayName(a).localeCompare(formatSpeciesDisplayName(b)),
      )
    : [];
  const withStones = sortedSpecies.filter((key) => stonesFor(key).length > 0);

  function edit(patch: Partial<RegulationConfigEntry>) {
    if (editing) setDraft({ ...editing, ...patch });
  }
  const isDirty =
    !!editing &&
    JSON.stringify(editing) !== JSON.stringify(config.regulations?.[editing.id] ?? null);

  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <p className="max-w-3xl text-sm text-zinc-600">
        Prepare a new regulation before it starts: create it as a draft (copied from another), set
        its legal Pokémon, held items and Mega Stones, and make it current on the day. A draft only
        shows to admins and moderators. Changes reach the rest of the site within about 10 minutes.
      </p>

      <section className="flex flex-col gap-2">
        <h2 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">Regulations</h2>
        <ul className="flex flex-col divide-y divide-zinc-200 rounded-lg border border-zinc-200">
          {REGULATIONS.map((regulation) => {
            const entry = config.regulations?.[regulation.id];
            return (
              <li
                key={regulation.id}
                className={cn(
                  "flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm",
                  selected === regulation.id && "bg-zinc-100",
                )}
              >
                <span className="font-medium text-zinc-900">{regulation.label}</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    regulation.status === "current"
                      ? "bg-green-100 text-green-800"
                      : regulation.status === "draft"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-zinc-200 text-zinc-700",
                  )}
                >
                  {statusLabel[regulation.status ?? "past"]}
                </span>
                <span className="text-xs text-zinc-500">
                  {regulation.speciesKeys.length} Pokémon · {regulation.items.length} items
                  {regulation.custom ? "" : " · in code"}
                </span>
                <div className="ml-auto flex items-center gap-3">
                  {entry && (
                    <TextAction
                      onClick={() => {
                        setSelected(regulation.id);
                        setDraft(entry);
                      }}
                    >
                      Edit
                    </TextAction>
                  )}
                  {regulation.status !== "current" && (
                    <TextAction disabled={isSaving} onClick={() => makeCurrent(regulation)}>
                      Make current
                    </TextAction>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-zinc-600">
            New regulation
            <input
              value={newLabel}
              onChange={(event) => setNewLabel(event.target.value)}
              placeholder="Regulation M-D"
              className="h-9 w-56 rounded-md border border-zinc-300 bg-field px-2 text-sm text-zinc-900"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-zinc-600">
            Copied from
            <Select
              variant="field"
              ariaLabel="Copied from"
              value={copyFrom}
              onChange={setCopyFrom}
              options={REGULATIONS.map((regulation) => ({
                value: regulation.id,
                label: regulation.label,
              }))}
            />
          </label>
          <Button onClick={create} disabled={isSaving || !regulationIdFor(newLabel)}>
            Create draft
          </Button>
        </div>
      </section>

      {editing && (
        <section className="flex flex-col gap-5 rounded-xl border border-zinc-200 bg-raised p-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold text-zinc-900">{editing.label}</h2>
            <span className="text-xs text-zinc-500">
              {source ? `Copied from ${source.label}` : ""}
            </span>
            <div className="ml-auto flex items-center gap-3">
              {editing.status === "draft" ? (
                <span className="text-xs text-amber-700">Draft — staff only</span>
              ) : null}
              <TextAction disabled={isSaving} onClick={() => remove(editing)}>
                Delete
              </TextAction>
              <Button
                disabled={isSaving || !isDirty}
                onClick={() => save(editing, `${editing.label} saved`)}
              >
                Save
              </Button>
            </div>
          </div>

          {/* Pokémon */}
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
              Pokémon · {editing.speciesKeys.length}
            </h3>
            <input
              value={speciesQuery}
              onChange={(event) => setSpeciesQuery(event.target.value)}
              placeholder="Add a Pokémon (e.g. Heatran)"
              className="h-9 w-72 rounded-md border border-zinc-300 bg-field px-2 text-sm text-zinc-900"
            />
            {speciesResults.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {speciesResults.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      const stones = stonesFor(key);
                      edit({
                        speciesKeys: [...editing.speciesKeys, key],
                        // A Pokémon added with a Mega Stone in the data gets it on; turn it off below.
                        ...(stones.length > 0
                          ? { megaStones: { ...editing.megaStones, [key]: stones } }
                          : {}),
                      });
                      setSpeciesQuery("");
                    }}
                    className="flex items-center gap-1 rounded-full border border-zinc-300 bg-zinc-50 py-0.5 pr-2.5 pl-1 text-sm hover:border-zinc-500"
                  >
                    <PokemonSprite species={formatSpeciesDisplayName(key)} size={24} />+{" "}
                    {formatSpeciesDisplayName(key)}
                  </button>
                ))}
              </div>
            )}
            <ul className="flex flex-wrap gap-1.5">
              {sortedSpecies.map((key) => {
                const isNew = !!source && !source.speciesKeys.includes(key);
                return (
                  <li
                    key={key}
                    className={cn(
                      "flex items-center gap-1 rounded-full border py-0.5 pr-1 pl-1 text-xs",
                      isNew ? "border-green-400 bg-green-50" : "border-zinc-200 bg-zinc-50",
                    )}
                    title={isNew ? `New in ${editing.label}` : undefined}
                  >
                    <PokemonSprite species={formatSpeciesDisplayName(key)} size={20} />
                    {formatSpeciesDisplayName(key)}
                    <button
                      type="button"
                      aria-label={`Remove ${formatSpeciesDisplayName(key)}`}
                      onClick={() => {
                        const megaStones = { ...editing.megaStones };
                        delete megaStones[key];
                        edit({
                          speciesKeys: editing.speciesKeys.filter((k) => k !== key),
                          megaStones,
                        });
                      }}
                      className="rounded-full px-1 text-zinc-400 hover:text-red-600"
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Mega Stones */}
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
              Mega Stones · {Object.values(editing.megaStones).flat().length}
            </h3>
            <p className="text-xs text-zinc-500">
              The listed Pokémon with a Mega Evolution in the data — turn its stone on for it to
              Mega Evolve in this regulation.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {withStones.flatMap((key) =>
                stonesFor(key).map((stone) => {
                  const on = (editing.megaStones[key] ?? []).includes(stone);
                  return (
                    <TogglePill
                      key={`${key}-${stone}`}
                      active={on}
                      onClick={() => {
                        const current = editing.megaStones[key] ?? [];
                        const next = on ? current.filter((s) => s !== stone) : [...current, stone];
                        const megaStones = { ...editing.megaStones, [key]: next };
                        if (next.length === 0) delete megaStones[key];
                        edit({ megaStones });
                      }}
                      className="flex items-center gap-1 px-2 py-0.5 text-xs"
                    >
                      <ItemIcon item={stone} size={16} />
                      {stone}
                    </TogglePill>
                  );
                }),
              )}
            </div>
          </div>

          {/* Items */}
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
              Held items and Berries · {editing.items.length}
            </h3>
            <input
              value={itemQuery}
              onChange={(event) => setItemQuery(event.target.value)}
              placeholder="Add an item (e.g. Choice Specs)"
              className="h-9 w-72 rounded-md border border-zinc-300 bg-field px-2 text-sm text-zinc-900"
            />
            {itemResults.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {itemResults.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      edit({ items: [...editing.items, name] });
                      setItemQuery("");
                    }}
                    className="flex items-center gap-1 rounded-full border border-zinc-300 bg-zinc-50 px-2 py-0.5 text-sm hover:border-zinc-500"
                  >
                    <ItemIcon item={name} size={16} />+ {name}
                  </button>
                ))}
              </div>
            )}
            <ul className="flex flex-wrap gap-1.5">
              {[...editing.items].sort().map((name) => {
                const isNew = !!source && !source.items.includes(name);
                return (
                  <li
                    key={name}
                    className={cn(
                      "flex items-center gap-1 rounded-full border py-0.5 pr-1 pl-1.5 text-xs",
                      isNew ? "border-green-400 bg-green-50" : "border-zinc-200 bg-zinc-50",
                    )}
                  >
                    <ItemIcon item={name} size={16} />
                    {name}
                    <button
                      type="button"
                      aria-label={`Remove ${name}`}
                      onClick={() => edit({ items: editing.items.filter((item) => item !== name) })}
                      className="rounded-full px-1 text-zinc-400 hover:text-red-600"
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
