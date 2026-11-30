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
  const [megaQuery, setMegaQuery] = useState("");
  const [tab, setTab] = useState<"pokemon" | "megas" | "items">("pokemon");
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
  // What changed from the regulation it was copied from.
  const sourceStones = new Set(
    source ? source.speciesKeys.flatMap((key) => source.megaStoneItemsForSpecies(key)) : [],
  );
  const stonesNow = new Set(editing ? Object.values(editing.megaStones).flat() : []);
  const changes =
    editing && source
      ? {
          addedSpecies: sortedSpecies.filter((key) => !source.speciesKeys.includes(key)),
          removedSpecies: source.speciesKeys.filter((key) => !editing.speciesKeys.includes(key)),
          addedItems: editing.items.filter((item) => !source.items.includes(item)),
          removedItems: source.items.filter((item) => !editing.items.includes(item)),
          addedStones: [...stonesNow].filter((stone) => !sourceStones.has(stone)),
          removedStones: [...sourceStones].filter((stone) => !stonesNow.has(stone)),
        }
      : null;
  const shownSpecies = foldedSpecies
    ? sortedSpecies.filter((key) =>
        foldForSearch(formatSpeciesDisplayName(key)).includes(foldedSpecies),
      )
    : sortedSpecies;
  const shownItems = editing
    ? [...editing.items]
        .sort()
        .filter((name) => !foldedItem || foldForSearch(name).includes(foldedItem))
    : [];
  const foldedMega = foldForSearch(megaQuery.trim());
  const shownStoneSpecies = withStones.filter(
    (key) =>
      !foldedMega ||
      foldForSearch(formatSpeciesDisplayName(key)).includes(foldedMega) ||
      stonesFor(key).some((stone) => foldForSearch(stone).includes(foldedMega)),
  );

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
        <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-raised p-4">
          {/* Header: name, where it came from, its state and actions. */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="text-lg font-semibold text-zinc-900">{editing.label}</h2>
            {editing.status === "draft" && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                Draft · staff only
              </span>
            )}
            {source && <span className="text-xs text-zinc-500">Copied from {source.label}</span>}
            <div className="ml-auto flex items-center gap-3">
              <TextAction disabled={isSaving} onClick={() => remove(editing)}>
                Delete
              </TextAction>
              <Button
                disabled={isSaving || !isDirty}
                onClick={() => save(editing, `${editing.label} saved`)}
              >
                {isDirty ? "Save changes" : "Saved"}
              </Button>
            </div>
          </div>

          {/* What's different from the regulation it was copied from — the part that matters. */}
          {changes && source && (
            <div className="flex flex-col gap-2 rounded-lg bg-zinc-50 p-3">
              <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
                Changes from {source.label}
              </h3>
              {Object.values(changes).every((list) => list.length === 0) ? (
                <p className="text-sm text-zinc-500">
                  None yet — add or remove Pokémon and items below.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5 text-sm">
                  {changes.addedSpecies.length + changes.removedSpecies.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="w-20 text-xs text-zinc-500">Pokémon</span>
                      {changes.addedSpecies.map((key) => (
                        <span
                          key={key}
                          title={formatSpeciesDisplayName(key)}
                          className="flex items-center gap-0.5 rounded-full bg-green-100 py-0.5 pr-2 pl-0.5 text-xs font-medium text-green-800"
                        >
                          <PokemonSprite species={formatSpeciesDisplayName(key)} size={22} />+{" "}
                          {formatSpeciesDisplayName(key)}
                        </span>
                      ))}
                      {changes.removedSpecies.map((key) => (
                        <span
                          key={key}
                          className="flex items-center gap-0.5 rounded-full bg-red-100 py-0.5 pr-2 pl-0.5 text-xs font-medium text-red-800"
                        >
                          <PokemonSprite species={formatSpeciesDisplayName(key)} size={22} />−{" "}
                          {formatSpeciesDisplayName(key)}
                        </span>
                      ))}
                    </div>
                  )}
                  {changes.addedStones.length + changes.removedStones.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="w-20 text-xs text-zinc-500">Mega Stones</span>
                      {changes.addedStones.map((stone) => (
                        <span
                          key={stone}
                          className="flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800"
                        >
                          <ItemIcon item={stone} size={16} />+ {stone}
                        </span>
                      ))}
                      {changes.removedStones.map((stone) => (
                        <span
                          key={stone}
                          className="flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800"
                        >
                          <ItemIcon item={stone} size={16} />− {stone}
                        </span>
                      ))}
                    </div>
                  )}
                  {changes.addedItems.length + changes.removedItems.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="w-20 text-xs text-zinc-500">Items</span>
                      {changes.addedItems.map((item) => (
                        <span
                          key={item}
                          className="flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800"
                        >
                          <ItemIcon item={item} size={16} />+ {item}
                        </span>
                      ))}
                      {changes.removedItems.map((item) => (
                        <span
                          key={item}
                          className="flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800"
                        >
                          <ItemIcon item={item} size={16} />− {item}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* One list at a time. */}
          <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-2">
            {(
              [
                ["pokemon", `Pokémon · ${editing.speciesKeys.length}`],
                ["megas", `Mega Stones · ${stonesNow.size}`],
                ["items", `Items · ${editing.items.length}`],
              ] as const
            ).map(([id, label]) => (
              <TogglePill
                key={id}
                active={tab === id}
                onClick={() => setTab(id)}
                className="px-3 py-1 text-sm"
              >
                {label}
              </TogglePill>
            ))}
            <input
              value={tab === "pokemon" ? speciesQuery : tab === "items" ? itemQuery : megaQuery}
              onChange={(event) =>
                tab === "pokemon"
                  ? setSpeciesQuery(event.target.value)
                  : tab === "items"
                    ? setItemQuery(event.target.value)
                    : setMegaQuery(event.target.value)
              }
              placeholder={
                tab === "pokemon"
                  ? "Find or add a Pokémon (e.g. Heatran)"
                  : tab === "items"
                    ? "Find or add an item (e.g. Choice Specs)"
                    : "Find a Pokémon or stone"
              }
              className="ml-auto h-8 w-full rounded-md border border-zinc-300 bg-field px-2 text-sm text-zinc-900 sm:w-72"
            />
          </div>

          {tab === "pokemon" && (
            <div className="flex flex-col gap-3">
              {speciesResults.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-zinc-500">Add:</span>
                  {speciesResults.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        const stones = stonesFor(key);
                        edit({
                          speciesKeys: [...editing.speciesKeys, key],
                          // A Pokémon with a Mega Stone in the data gets it on; turn it off in Mega Stones.
                          ...(stones.length > 0
                            ? { megaStones: { ...editing.megaStones, [key]: stones } }
                            : {}),
                        });
                        setSpeciesQuery("");
                      }}
                      className="flex items-center gap-1 rounded-full border border-dashed border-zinc-400 py-0.5 pr-2.5 pl-1 text-sm text-zinc-700 hover:border-zinc-600 hover:bg-zinc-50"
                    >
                      <PokemonSprite species={formatSpeciesDisplayName(key)} size={22} />+{" "}
                      {formatSpeciesDisplayName(key)}
                    </button>
                  ))}
                </div>
              )}
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1.5">
                {shownSpecies.map((key) => {
                  const name = formatSpeciesDisplayName(key);
                  const isNew = changes?.addedSpecies.includes(key);
                  return (
                    <li
                      key={key}
                      title={name}
                      className={cn(
                        "group relative flex flex-col items-center gap-0.5 rounded-lg border p-1 text-center",
                        isNew ? "border-green-400 bg-green-50" : "border-zinc-200 bg-zinc-50",
                      )}
                    >
                      <PokemonSprite species={name} size={40} />
                      <span className="w-full truncate text-[11px] text-zinc-700">{name}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${name}`}
                        onClick={() => {
                          const megaStones = { ...editing.megaStones };
                          delete megaStones[key];
                          edit({
                            speciesKeys: editing.speciesKeys.filter((k) => k !== key),
                            megaStones,
                          });
                        }}
                        className="absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full text-xs text-zinc-400 opacity-0 group-hover:opacity-100 hover:bg-red-100 hover:text-red-600 focus:opacity-100"
                      >
                        ×
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {tab === "megas" && (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-zinc-500">
                The regulation&apos;s Pokémon that have a Mega Evolution in the data — a stone on
                lets it Mega Evolve here.
              </p>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-1.5">
                {shownStoneSpecies.flatMap((key) =>
                  stonesFor(key).map((stone) => {
                    const on = (editing.megaStones[key] ?? []).includes(stone);
                    return (
                      <li key={`${key}-${stone}`}>
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={() => {
                            const current = editing.megaStones[key] ?? [];
                            const next = on
                              ? current.filter((s) => s !== stone)
                              : [...current, stone];
                            const megaStones = { ...editing.megaStones, [key]: next };
                            if (next.length === 0) delete megaStones[key];
                            edit({ megaStones });
                          }}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-lg border px-2 py-1 text-left text-xs transition-colors",
                            on
                              ? "border-zinc-700 bg-zinc-50 text-zinc-900"
                              : "border-zinc-200 text-zinc-400 hover:border-zinc-400",
                          )}
                        >
                          <PokemonSprite
                            species={formatSpeciesDisplayName(key)}
                            item={on ? stone : undefined}
                            size={28}
                          />
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate font-medium">
                              {formatSpeciesDisplayName(key)}
                            </span>
                            <span className="flex items-center gap-1 truncate">
                              <ItemIcon item={stone} size={14} />
                              {stone}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  }),
                )}
              </ul>
            </div>
          )}

          {tab === "items" && (
            <div className="flex flex-col gap-3">
              {itemResults.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-zinc-500">Add:</span>
                  {itemResults.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        edit({ items: [...editing.items, name] });
                        setItemQuery("");
                      }}
                      className="flex items-center gap-1 rounded-full border border-dashed border-zinc-400 px-2 py-0.5 text-sm text-zinc-700 hover:border-zinc-600 hover:bg-zinc-50"
                    >
                      <ItemIcon item={name} size={16} />+ {name}
                    </button>
                  ))}
                </div>
              )}
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-1.5">
                {shownItems.map((name) => {
                  const isNew = changes?.addedItems.includes(name);
                  return (
                    <li
                      key={name}
                      className={cn(
                        "group relative flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs text-zinc-700",
                        isNew ? "border-green-400 bg-green-50" : "border-zinc-200 bg-zinc-50",
                      )}
                    >
                      <ItemIcon item={name} size={18} />
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${name}`}
                        onClick={() =>
                          edit({ items: editing.items.filter((item) => item !== name) })
                        }
                        className="flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 opacity-0 group-hover:opacity-100 hover:bg-red-100 hover:text-red-600 focus:opacity-100"
                      >
                        ×
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
