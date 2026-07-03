import { loadConfig, loadLabels } from "./config.js";
import { QobuzClient } from "./qobuz/client.js";
import {
  getArtistAlbums,
  getFollowedArtists,
  getLabelAlbums,
  type QobuzAlbum,
} from "./qobuz/releases.js";
import { MusicBrainzClient } from "./musicbrainz/client.js";
import { canonicalize } from "./dedup.js";
import { loadSeen, saveSeen } from "./state.js";
import { renderDigest } from "./email/template.js";
import { sendDigest } from "./email/send.js";

function withinLookback(dateStr: string | null, days: number): boolean {
  if (!dateStr) return false;
  const date = new Date(dateStr).getTime();
  if (Number.isNaN(date)) return false;
  // Include near-future dates (announced pre-orders) plus the lookback window.
  const now = Date.now();
  const past = now - days * 86_400_000;
  const future = now + 14 * 86_400_000;
  return date >= past && date <= future;
}

async function main(): Promise<void> {
  const config = loadConfig();
  console.log(
    `[config] lookback=${config.lookbackDays}d seedOnly=${config.seedOnly} dryRun=${config.dryRun}`,
  );

  const qobuz = await QobuzClient.login(config.qobuz);
  console.log("[qobuz] authenticated");

  const [artists, labels] = await Promise.all([getFollowedArtists(qobuz), loadLabels()]);
  console.log(`[qobuz] following ${artists.length} artists, ${labels.length} labels`);

  const candidates: QobuzAlbum[] = [];
  for (const artist of artists) {
    try {
      candidates.push(...(await getArtistAlbums(qobuz, artist)));
    } catch (e) {
      console.warn(`[qobuz] artist ${artist.name} failed: ${(e as Error).message}`);
    }
  }
  for (const label of labels) {
    try {
      candidates.push(...(await getLabelAlbums(qobuz, label)));
    } catch (e) {
      console.warn(`[qobuz] label ${label.name} failed: ${(e as Error).message}`);
    }
  }

  const recent = candidates.filter((a) => withinLookback(a.releaseDate, config.lookbackDays));
  console.log(`[filter] ${recent.length}/${candidates.length} albums within lookback`);

  const mb = await MusicBrainzClient.create();
  const releases = await canonicalize(recent, mb);
  await mb.persist();
  console.log(`[dedup] ${releases.length} canonical releases`);

  const seen = await loadSeen();
  const fresh = releases.filter((r) => !(r.key in seen));
  console.log(`[state] ${fresh.length} new (not previously seen)`);

  // Record everything so a release never notifies twice.
  const now = new Date().toISOString();
  for (const r of fresh) {
    seen[r.key] = {
      firstSeen: now,
      title: r.album.title,
      artist: r.album.artist,
      qobuzId: r.album.qobuzId,
    };
  }

  if (config.seedOnly) {
    await saveSeen(seen);
    console.log(`[seed] marked ${fresh.length} releases as seen, no email sent`);
    return;
  }

  if (fresh.length === 0) {
    console.log("[email] nothing new, skipping send");
    return;
  }

  const digest = renderDigest(fresh);
  if (config.dryRun) {
    console.log(`[dry-run] would send: ${digest.subject}`);
    console.log(digest.text);
    return;
  }

  await sendDigest(config.email, digest);
  await saveSeen(seen);
  console.log(`[email] sent digest with ${fresh.length} releases`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
