import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

const root = process.cwd();
const output = join(root, "public");
const htmlFiles = ["index.html", "admin.html"];
const assetPattern = /\\b(href|src)=(["'])([^"']+\\.(?:css|js)(?:\\?[^"']*)?)\\2/gi;

function localAssetPath(reference) {
  if (/^(?:[a-z]+:|\\/\\/|#|data:)/i.test(reference)) return null;
  const pathname = reference.split("?")[0].split("#")[0];
  return join(output, pathname.replace(/^\\//, ""));
}

for (const htmlFile of htmlFiles) {
  const filePath = join(output, htmlFile);
  let html = await readFile(filePath, "utf8");
  const replacements = [];
  for (const match of html.matchAll(assetPattern)) {
    const reference = match[3];
    const assetPath = localAssetPath(reference);
    if (!assetPath) continue;
    const bytes = await readFile(assetPath);
    const version = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
    const [pathname, fragment = ""] = reference.split("#", 2);
    const [base, query = ""] = pathname.split("?", 2);
    const params = new URLSearchParams(query);
    params.set("v", version);
    const updated = base + "?" + params.toString() + (fragment ? "#" + fragment : "");
    replacements.push([reference, updated]);
  }
  for (const [from, to] of replacements) {
    html = html.replaceAll(from, to);
  }
  await writeFile(filePath, html);
}

console.log("Applied content-hash cache versions to local CSS and JavaScript assets.");
