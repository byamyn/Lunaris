import { readFile } from "node:fs/promises";

const browserEngine = await readFile("js/engine.js", "utf8");
const edgeEngine = await readFile("supabase/functions/lunaris-game/engine.js", "utf8");

if (browserEngine !== edgeEngine) {
  throw new Error("Browser and Supabase game engines must remain identical.");
}

console.log("Browser and Supabase game engines are synchronized.");
