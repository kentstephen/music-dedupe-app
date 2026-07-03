import { QobuzClient } from "./client.js";
import type { FollowedLabel } from "../config.js";

/** A candidate new release, before dedup. */
export interface QobuzAlbum {
  qobuzId: string;
  title: string;
  artist: string;
  /** UPC / barcode when Qobuz exposes it; used as the primary dedup key. */
  upc: string | null;
  releaseDate: string | null; // YYYY-MM-DD
  coverUrl: string | null;
  /** Where this album surfaced from, for grouping in the digest. */
  source: { kind: "artist" | "label"; name: string };
}

interface RawAlbum {
  id: string;
  title: string;
  artist?: { name?: string };
  performer?: { name?: string };
  upc?: string;
  release_date_original?: string;
  release_date_stream?: string;
  image?: { large?: string; small?: string };
}

interface AlbumsEnvelope {
  albums?: { items?: RawAlbum[] };
}

function normalizeAlbum(
  raw: RawAlbum,
  source: QobuzAlbum["source"],
): QobuzAlbum {
  return {
    qobuzId: String(raw.id),
    title: raw.title,
    artist: raw.artist?.name ?? raw.performer?.name ?? source.name,
    upc: raw.upc ?? null,
    releaseDate: raw.release_date_original ?? raw.release_date_stream ?? null,
    coverUrl: raw.image?.large ?? raw.image?.small ?? null,
    source,
  };
}

export interface FollowedArtist {
  id: number;
  name: string;
}

/** All artists the signed-in user follows (favorites of type "artists"). */
export async function getFollowedArtists(client: QobuzClient): Promise<FollowedArtist[]> {
  const out: FollowedArtist[] = [];
  const pageSize = 200;
  for (let offset = 0; ; offset += pageSize) {
    const data = await client.get<{
      artists?: { items?: { id: number; name: string }[]; total?: number };
    }>("favorite/getUserFavorites", { type: "artists", limit: pageSize, offset });
    const items = data.artists?.items ?? [];
    out.push(...items.map((a) => ({ id: a.id, name: a.name })));
    const total = data.artists?.total ?? out.length;
    if (out.length >= total || items.length === 0) break;
  }
  return out;
}

/** Recent albums for one followed artist. */
export async function getArtistAlbums(
  client: QobuzClient,
  artist: FollowedArtist,
  limit = 50,
): Promise<QobuzAlbum[]> {
  const data = await client.get<AlbumsEnvelope>("artist/get", {
    artist_id: artist.id,
    extra: "albums",
    limit,
    offset: 0,
  });
  return (data.albums?.items ?? []).map((raw) =>
    normalizeAlbum(raw, { kind: "artist", name: artist.name }),
  );
}

/** Recent albums for one followed label. */
export async function getLabelAlbums(
  client: QobuzClient,
  label: FollowedLabel,
  limit = 100,
): Promise<QobuzAlbum[]> {
  const data = await client.get<AlbumsEnvelope>("label/get", {
    label_id: label.id,
    extra: "albums",
    limit,
    offset: 0,
  });
  return (data.albums?.items ?? []).map((raw) =>
    normalizeAlbum(raw, { kind: "label", name: label.name }),
  );
}
