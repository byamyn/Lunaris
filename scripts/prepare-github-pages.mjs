import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const output = join(root, "public");
const vercelOrigin = "https://lunaris-byamyn.vercel.app";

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

// GitHub Pages serves this repository below /Lunaris/, so use document-relative assets.
await rewrite("index.html", [
  ['href="/styles.css"', 'href="styles.css"'],
  ['href="/premium.css"', 'href="premium.css"'],
  ['src="/js/engine.js"', 'src="js/engine.js"'],
  ['src="/js/rooms.js"', 'src="js/rooms.js"'],
  ['src="/js/app.js"', 'src="js/app.js"'],
]);
await rewrite("styles.css", [
  ['url("/assets/lunaris-background.jpg")', 'url("assets/lunaris-background.jpg")'],
]);
await rewrite("js/rooms.js", [
  ['fetch("/api/config"', `fetch("${vercelOrigin}/api/config"`],
  ['redirectTo:window.location.origin', `redirectTo:"${vercelOrigin}"`],
]);

console.log("Prepared GitHub Pages frontend in ./public");
