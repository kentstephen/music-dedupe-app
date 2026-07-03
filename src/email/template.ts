import type { CanonicalRelease } from "../dedup.js";

const QOBUZ_ALBUM_URL = "https://open.qobuz.com/album";

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

function sourceLabel(sources: CanonicalRelease["sources"]): string {
  return sources
    .map((s) => `${s.kind === "label" ? "Label" : "Artist"}: ${s.name}`)
    .join(" · ");
}

/**
 * Colorblind-safe digest (blue/neutral only, no red-vs-green signalling).
 * Table-based layout for broad email-client support.
 */
export function renderDigest(releases: CanonicalRelease[]): { subject: string; html: string; text: string } {
  const sorted = [...releases].sort((a, b) =>
    (b.album.releaseDate ?? "").localeCompare(a.album.releaseDate ?? ""),
  );

  const rows = sorted
    .map((r) => {
      const a = r.album;
      const cover = a.coverUrl
        ? `<img src="${esc(a.coverUrl)}" width="96" height="96" alt="" style="display:block;border-radius:8px;background:#e8ecf1;" />`
        : `<div style="width:96px;height:96px;border-radius:8px;background:#e8ecf1;"></div>`;
      const playUrl = `${QOBUZ_ALBUM_URL}/${esc(a.qobuzId)}`;
      return `
      <tr>
        <td style="padding:16px 0;border-bottom:1px solid #e3e8ee;vertical-align:top;">
          <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;">
            <tr>
              <td width="96" style="vertical-align:top;">${cover}</td>
              <td style="padding-left:16px;vertical-align:top;">
                <div style="font-size:16px;font-weight:600;color:#0f1720;line-height:1.3;">${esc(a.title)}</div>
                <div style="font-size:14px;color:#3d4753;margin-top:2px;">${esc(a.artist)}</div>
                <div style="font-size:12px;color:#6b7686;margin-top:6px;">
                  ${a.releaseDate ? esc(a.releaseDate) + " · " : ""}${esc(sourceLabel(r.sources))}
                </div>
                <a href="${playUrl}" style="display:inline-block;margin-top:10px;padding:8px 16px;background:#1e5fbf;color:#ffffff;font-size:13px;font-weight:600;text-decoration:none;border-radius:6px;">Play on Qobuz</a>
              </td>
            </tr>
          </table>
        </td>
      </tr>`;
    })
    .join("");

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f4f6f9;">
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;background:#f4f6f9;">
      <tr>
        <td align="center" style="padding:24px 12px;">
          <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#ffffff;border-radius:12px;padding:24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
            <tr><td>
              <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#1e5fbf;font-weight:700;">New Releases</div>
              <div style="font-size:22px;font-weight:700;color:#0f1720;margin-top:4px;">${sorted.length} new ${sorted.length === 1 ? "release" : "releases"} from your follows</div>
            </td></tr>
            <tr><td>
              <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;">${rows}</table>
            </td></tr>
            <tr><td style="padding-top:16px;font-size:11px;color:#8a94a3;">
              Deduplicated via MusicBrainz. Sources are the Qobuz artists and labels you follow.
            </td></tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = sorted
    .map(
      (r) =>
        `${r.album.title} - ${r.album.artist}${r.album.releaseDate ? ` (${r.album.releaseDate})` : ""}\n${QOBUZ_ALBUM_URL}/${r.album.qobuzId}`,
    )
    .join("\n\n");

  const subject = `${sorted.length} new ${sorted.length === 1 ? "release" : "releases"} from your Qobuz follows`;
  return { subject, html, text };
}
