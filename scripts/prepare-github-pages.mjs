import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const output = join(root, "public");
const vercelOrigin = "https://lunaris-byamyn.vercel.app";
const supabaseUrl = process.env.SUPABASE_URL;
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
if (!supabaseUrl || !publishableKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY GitHub Actions secret");
}

async function rewrite(path, replacements) {
  const file = join(output, path);
  let content = await readFile(file, "utf8");
  for (const [from, to] of replacements) {
    if (!content.includes(from)) {
      throw new Error(`Expected GitHub Pages path not found in ${path}: ${from}`);
    }
    content = content.replaceAll(from, to);
  }
  await writeFile(file, content);
}

// GitHub Pages serves this repository below /Lunaris/, so convert
// root-relative local asset references without depending on hard-coded versions.
const indexPath = join(output, "index.html");
let indexHtml = await readFile(indexPath, "utf8");
indexHtml = indexHtml.replace(/\b(href|src)=(["'])\/(?!\/)([^"']+)\2/g, (_match, attr, quote, path) => attr + "=" + quote + path + quote);
await writeFile(indexPath, indexHtml);

await rewrite("styles.css", [
  ['url("/assets/lunaris-background.jpg")', 'url("assets/lunaris-background.jpg")'],
]);
await rewrite("js/rooms.js", [
  ['fetch("/api/config"', 'fetch("config.json"'],
  ['redirectTo:window.location.origin', `redirectTo:"${vercelOrigin}"`],
]);

await writeFile(join(output, "config.json"), JSON.stringify({ url: supabaseUrl, publishableKey }));

console.log("Prepared GitHub Pages frontend in ./public");
