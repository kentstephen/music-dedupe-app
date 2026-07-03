import type { MusicBrainzClient } from "./musicbrainz/client.js";
import type { QobuzAlbum } from "./qobuz/releases.js";

/** An album collapsed to a single canonical identity across editions/sources. */
export interface CanonicalRelease {
  /** Stable dedup key: MB release-group when known, else UPC, else a slug. */
  key: string;
  album: QobuzAlbum;
  /** Every source (artist/label) this release surfaced from. */
  sources: QobuzAlbum["source"][];
}

function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/**
 * Assign each candidate album a canonical key via MusicBrainz, then merge
 * albums that share a key (same release surfaced via multiple follows, or
 * multiple Qobuz editions of one release-group).
 */
export async function canonicalize(
  albums: QobuzAlbum[],
  mb: MusicBrainzClient,
): Promise<CanonicalRelease[]> {
  const byKey = new Map<string, CanonicalRelease>();

  for (const album of albums) {
    const rgid = await mb.releaseGroupId({
      upc: album.upc,
      artist: album.artist,
      title: album.title,
    });
    const key = rgid
      ? `mb-rg:${rgid}`
      : album.upc
        ? `upc:${album.upc}`
        : `slug:${slug(album.artist)}|${slug(album.title)}`;

    const existing = byKey.get(key);
    if (existing) {
      if (!existing.sources.some((s) => s.kind === album.source.kind && s.name === album.source.name)) {
        existing.sources.push(album.source);
      }
    } else {
      byKey.set(key, { key, album, sources: [album.source] });
    }
  }

  return [...byKey.values()];
}
