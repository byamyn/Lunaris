// Single source of truth: the map geometry lives in Lunaris-forest.html (the first inline <script>).
// The Edge Function validates player movement against the very same colliders, so this script
// regenerates supabase/functions/lunaris-game/forest-map.js from it. `--check` fails if it is stale.
import { readFile, writeFile } from "node:fs/promises";

const target = "supabase/functions/lunaris-game/forest-map.js";
const html = await readFile("Lunaris-forest.html", "utf8");
const source = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)]
  .map((m) => m[1]).find((code) => code.includes("var api = { buildMap"));
if (!source || !source.includes("})(this);")) throw new Error("Map script not found in Lunaris-forest.html");

const output = `// AUTO-GENERATED from Lunaris-forest.html by scripts/sync-forest-map.mjs — do not edit by hand.
const module = { exports: {} };
${source.trim().replace("})(this);", "})({});")}
export const Forest = module.exports;
`;
if (process.argv.includes("--check")) {
  const current = await readFile(target, "utf8").catch(() => "");
  if (current !== output) throw new Error("forest-map.js is out of date. Run: node scripts/sync-forest-map.mjs");
  console.log("forest-map.js is in sync with Lunaris-forest.html");
} else {
  await writeFile(target, output);
  console.log("Wrote " + target + " (" + output.length + " bytes)");
}
