import { access, readFile } from "node:fs/promises";
import { join, relative } from "node:path";

const root = join(process.cwd(), "public");
const missing = [];

async function verify(reference, source) {
  const value = reference.trim();
  if (!value || /^(?:[a-z]+:|\/\/|#|data:|blob:)/i.test(value)) return;
  const url = new URL(value, "https://lunaris.invalid/" + source);
  const path = decodeURIComponent(url.pathname).replace(/^\/+/, "");
  if (!path) return;
  try {
    await access(join(root, path));
  } catch {
    missing.push({ source, reference: value, expected: relative(root, join(root, path)) });
  }
}

for (const htmlFile of ["index.html", "admin.html"]) {
  const html = await readFile(join(root, htmlFile), "utf8");
  for (const match of html.matchAll(/\b(?:src|href)=(["'])(.*?)\1/gi)) {
    await verify(match[2], htmlFile);
  }
}

const css = await readFile(join(root, "styles.css"), "utf8");
for (const match of css.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)) {
  await verify(match[2], "styles.css");
}

const forestHtml = await readFile(join(root, "Lunaris-forest.html"), "utf8");
for (const match of forestHtml.matchAll(/\b(?:src|href)=(["'])(.*?)\1/gi)) {
  await verify(match[2], "Lunaris-forest.html");
}

await verify("Lunaris-forest.html", "index.html");

if (missing.length) {
  for (const item of missing) {
    console.error(`Missing local asset: ${item.source} -> ${item.reference} (expected public/${item.expected})`);
  }
  process.exit(1);
}

console.log("Static asset checks passed for both HTML entry points, CSS references, and the forest map.");
