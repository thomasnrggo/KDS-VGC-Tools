"use client";

import { createContext, useContext, type ReactNode } from "react";
import Image from "next/image";
import { championsIconUrl, resolveSpeciesImage } from "@/lib/species/resolveSpeciesImage";
import { cn } from "@/lib/utils";
import { usePokemonText } from "@/hooks/useLanguage";

/** Sprites up to this size (px) are the Champions icons, unless told otherwise. */
const ICON_MAX_SIZE = 48;

interface PokemonSpriteProps {
  species: string;
  /** Held item — only used to infer a Mega Evolution sprite via resolveSpeciesImage. */
  item?: string;
  size?: number;
  /**
   * Fill the parent element instead of using an intrinsic pixel size — the
   * parent must be positioned (e.g. `relative`) and sized (e.g. `aspect-square`).
   * Lets the sprite scale proportionally with a responsive grid cell.
   */
  fill?: boolean;
  /**
   * Its Pokémon Champions menu icon instead of the artwork: easier to tell
   * apart when small. On by default up to ICON_MAX_SIZE; a `fill` sprite
   * doesn't know its size, so pass it where the tile is that small.
   */
  icon?: boolean;
}

/**
 * `unoptimized` on both <Image>s below: these are our own pre-compressed
 * static PNGs (see PLANNING.md's sprite pipeline) — running them through
 * Next's Image Optimization again is pure overhead (extra serverless
 * invocations per unique size, subject to Vercel's optimization rate limits),
 * and was the main cause of slow-to-appear sprites in production.
 */
/** Whether sprites show their name on hover (the browser's tooltip) — off inside a Pokémon card's trigger. */
const SpriteTitleContext = createContext(true);

/**
 * Sprites inside it don't show their name on hover: they open a Pokémon card
 * that already names it (PokemonHoverCard, the watch-outs' threat tiles), and
 * the browser's tooltip would sit on top of it.
 */
export function NoSpriteTitles({ children }: { children: ReactNode }) {
  return <SpriteTitleContext.Provider value={false}>{children}</SpriteTitleContext.Provider>;
}

export function PokemonSprite({
  species,
  item,
  size = 96,
  fill = false,
  icon = !fill && size <= ICON_MAX_SIZE,
}: PokemonSpriteProps) {
  const resolved = resolveSpeciesImage(species, item);
  // Only the label is translated — `species` itself stays the English name the sprite lookup needs.
  const label = usePokemonText().species(species);
  const title = useContext(SpriteTitleContext) ? label : undefined;

  if (!resolved) {
    return (
      <div
        role="img"
        aria-label={label}
        className={
          fill
            ? "absolute inset-0 flex items-center justify-center rounded-full bg-zinc-200 text-zinc-500"
            : "flex shrink-0 items-center justify-center rounded-full bg-zinc-200 text-zinc-500"
        }
        style={fill ? undefined : { width: size, height: size }}
        title={title}
      >
        <span aria-hidden="true" className="text-xs">
          ?
        </span>
      </div>
    );
  }

  const src = icon ? championsIconUrl(resolved) : resolved.imageUrl;

  if (fill) {
    return (
      <Image
        src={src}
        alt={label}
        title={title}
        fill
        unoptimized
        sizes="(max-width: 768px) 15vw, 80px"
        // The icons have a margin of their own.
        className={cn("object-contain", icon ? "p-0.5" : "p-1")}
      />
    );
  }

  return (
    <Image
      src={src}
      alt={label}
      title={title}
      width={size}
      height={size}
      unoptimized
      className="shrink-0 object-contain"
    />
  );
}
