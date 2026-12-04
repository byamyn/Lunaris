import { cp, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const output = join(root, "public");

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

for (const file of ["index.html", "styles.css", "premium.css", "character-ground.css", "profile-clean.css", "admin.html", "admin.css", "admin.js", "js", "assets"]) {
  await cp(join(root, file), join(output, file), { recursive: true });
}

await cp(join(root, "supabase/functions/_shared/engine.js"), join(output, "js/engine.js"));

console.log("Prepared Lunaris static frontend in ./public");
