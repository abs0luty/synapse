import { copyFile, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(here, "../../synapse");
const target = path.resolve(here, "../public/synapse");

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });

const entries = await readdir(source, { withFileTypes: true });
for (const entry of entries) {
  if (!entry.isFile() || !entry.name.endsWith(".py")) continue;
  await copyFile(path.join(source, entry.name), path.join(target, entry.name));
}

console.log(`Synced synapse package to ${path.relative(process.cwd(), target)}`);
