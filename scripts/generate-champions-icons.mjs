// One-off generator for public/pokemon-sprites/champions-icons/*.png and
// src/data/championsIcons.json (which icons exist) — not a runtime dependency.
// The menu icons of Pokémon Champions, from PokeAPI's sprite repo, for small
// tiles where the artwork in thumbnails-compressed is hard to read (the Calcs
// tab). Files are named like the artwork (dex number + form suffix, from
// src/data/species.json), so resolveSpeciesImage finds either.
//
// Megas Champions has no icon for yet, and the few Pokémon in FILL_GAPS, use
// Legends: Z-A's. Anything else without one keeps its artwork in the app.
//
// Re-run with `npm run generate:champions-icons` after generate:species, or
// when PokeAPI adds icons. Icons already downloaded are kept.

import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const CSV_BASE = "https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv";
const SPRITES_REPO = "https://api.github.com/repos/PokeAPI/sprites/git/trees";
const ICONS_PATH = "sprites/pokemon/versions/generation-ix";
const ICONS_BASE = `https://raw.githubusercontent.com/PokeAPI/sprites/master/${ICONS_PATH}`;
const CHAMPIONS = "champions/icons";
const LEGENDS_ZA = "legends-za/icons";
const FILL_GAPS = new Set(["floette"]);
const PARALLEL_DOWNLOADS = 12;
const PNG_SIGNATURE = "89504e470d0a1a0a";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SPECIES_PATH = path.join(__dirname, "../src/data/species.json");
const OUTPUT_DIR = path.join(__dirname, "../public/pokemon-sprites/champions-icons");
const MANIFEST_PATH = path.join(__dirname, "../src/data/championsIcons.json");

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  return res;
}

async function rows(filename) {
  const [header, ...lines] = (await (await get(`${CSV_BASE}/${filename}`)).text())
    .trim()
    .split("\n")
    .map((line) => line.split(","));
  return lines.map((cols) => Object.fromEntries(header.map((key, i) => [key, cols[i]])));
}

/** The PokeAPI ids that have a plain icon in `folder`. */
async function iconIds(folder) {
  const { tree, truncated } = await (
    await get(`${SPRITES_REPO}/master:${encodeURIComponent(`${ICONS_PATH}/${folder}`)}`)
  ).json();
  if (truncated) throw new Error(`GitHub cut the list of ${folder} short`);
  return new Set(tree.flatMap(({ path: file }) => /^(\d+)\.png$/.exec(file)?.[1] ?? []));
}

async function download(url, file) {
  try {
    await access(file);
    return;
  } catch {
    // Not there yet.
  }
  const bytes = Buffer.from(await (await get(url)).arrayBuffer());
  if (bytes.subarray(0, 8).toString("hex") !== PNG_SIGNATURE) throw new Error(`${url} isn't a PNG`);
  // As served there they weigh almost three times as much, with no visible difference.
  await sharp(bytes).png({ palette: true, quality: 90, effort: 10 }).toFile(file);
}

async function main() {
  const [speciesRows, pokemonRows, champions, legendsZa, species] = await Promise.all([
    rows("pokemon_species.csv"),
    rows("pokemon.csv"),
    iconIds(CHAMPIONS),
    iconIds(LEGENDS_ZA),
    readFile(SPECIES_PATH, "utf8").then(JSON.parse),
  ]);
  const speciesName = new Map(speciesRows.map((row) => [row.id, row.identifier]));

  /** File name (without .png) -> where its icon is. */
  const icons = new Map();
  for (const row of pokemonRows) {
    // The same keys as generate-species-data.mjs: a default form goes by its species' name.
    const key = row.is_default === "1" ? speciesName.get(row.species_id) : row.identifier;
    const entry = species[key];
    if (!entry) continue;
    const isGap = /-mega(-|$)/.test(key) || FILL_GAPS.has(key);
    const folder = champions.has(row.id)
      ? CHAMPIONS
      : isGap && legendsZa.has(row.id)
        ? LEGENDS_ZA
        : null;
    const name = [String(entry.dexId).padStart(4, "0"), entry.formSuffix].filter(Boolean).join("-");
    if (folder && !icons.has(name)) icons.set(name, `${ICONS_BASE}/${folder}/${row.id}.png`);
  }

  await mkdir(OUTPUT_DIR, { recursive: true });
  const queue = [...icons];
  await Promise.all(
    Array.from({ length: PARALLEL_DOWNLOADS }, async () => {
      for (let next = queue.pop(); next; next = queue.pop()) {
        await download(next[1], path.join(OUTPUT_DIR, `${next[0]}.png`));
      }
    }),
  );
  await writeFile(MANIFEST_PATH, `${JSON.stringify([...icons.keys()].sort(), null, 2)}\n`);
  const fromZa = [...icons.values()].filter((url) => url.includes(LEGENDS_ZA)).length;
  console.log(`${icons.size} icons (${fromZa} from Legends: Z-A)`);
}

await main();
