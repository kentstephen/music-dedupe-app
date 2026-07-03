import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DATA_DIR } from "./config.js";

const STATE_PATH = join(DATA_DIR, "seen.json");

export interface SeenEntry {
  firstSeen: string; // ISO timestamp
  title: string;
  artist: string;
  qobuzId: string;
}

export type SeenState = Record<string, SeenEntry>;

export async function loadSeen(): Promise<SeenState> {
  try {
    return JSON.parse(await readFile(STATE_PATH, "utf8")) as SeenState;
  } catch {
    return {};
  }
}

export async function saveSeen(state: SeenState): Promise<void> {
  await writeFile(STATE_PATH, JSON.stringify(state, null, 2) + "\n");
}
