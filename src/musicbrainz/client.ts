import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DATA_DIR } from "../config.js";

const MB_BASE = "https://musicbrainz.org/ws/2";
const USER_AGENT =
  "music-discovery-client-no-server/0.1 (https://github.com/; stephen.kent.data@gmail.com)";
const CACHE_PATH = join(DATA_DIR, "mb-cache.json");

/** MusicBrainz asks for no more than one request per second. */
const MIN_INTERVAL_MS = 1100;

export class MusicBrainzClient {
  private lastRequest = 0;
  private cache: Record<string, string | null> = {};
  private cacheDirty = false;

  static async create(): Promise<MusicBrainzClient> {
    const c = new MusicBrainzClient();
    try {
      c.cache = JSON.parse(await readFile(CACHE_PATH, "utf8"));
    } catch {
      c.cache = {};
    }
    return c;
  }

  private async throttle(): Promise<void> {
    const wait = this.lastRequest + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.lastRequest = Date.now();
  }

  private async query<T>(path: string): Promise<T> {
    await this.throttle();
    const res = await fetch(`${MB_BASE}/${path}`, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`MusicBrainz ${path} failed (${res.status})`);
    return (await res.json()) as T;
  }

  /**
   * Resolve an album to a MusicBrainz release-group MBID, which collapses
   * editions/reissues of the same work. Returns null when no confident match.
   * Cached to disk so repeated runs do not re-query the same albums.
   */
  async releaseGroupId(opts: {
    upc: string | null;
    artist: string;
    title: string;
  }): Promise<string | null> {
    const cacheKey = opts.upc
      ? `upc:${opts.upc}`
      : `at:${opts.artist.toLowerCase()}|${opts.title.toLowerCase()}`;
    if (cacheKey in this.cache) return this.cache[cacheKey]!;

    let rgid: string | null = null;

    if (opts.upc) {
      const data = await this.query<{
        releases?: { "release-group"?: { id?: string } }[];
      }>(`release?query=barcode:${encodeURIComponent(opts.upc)}&fmt=json&limit=1`);
      rgid = data.releases?.[0]?.["release-group"]?.id ?? null;
    }

    if (!rgid) {
      const q = `artist:"${lucene(opts.artist)}" AND releasegroup:"${lucene(opts.title)}"`;
      const data = await this.query<{
        "release-groups"?: { id: string; score?: number }[];
      }>(`release-group?query=${encodeURIComponent(q)}&fmt=json&limit=1`);
      const top = data["release-groups"]?.[0];
      if (top && (top.score ?? 0) >= 90) rgid = top.id;
    }

    this.cache[cacheKey] = rgid;
    this.cacheDirty = true;
    return rgid;
  }

  async persist(): Promise<void> {
    if (!this.cacheDirty) return;
    await writeFile(CACHE_PATH, JSON.stringify(this.cache, null, 2) + "\n");
    this.cacheDirty = false;
  }
}

/** Escape Lucene special characters in a search term. */
function lucene(term: string): string {
  return term.replace(/[+\-&|!(){}\[\]^"~*?:\\/]/g, " ").trim();
}
