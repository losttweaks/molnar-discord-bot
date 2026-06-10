import { readdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

export async function loadCommands() {
  const dir = join(here, "commands");
  const files = readdirSync(dir).filter((f) => f.endsWith(".js"));
  const map = new Map();
  for (const f of files) {
    const mod = await import(pathToFileURL(join(dir, f)).href);
    map.set(mod.data.name, mod);
  }
  return map;
}
