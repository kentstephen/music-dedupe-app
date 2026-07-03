import { createHash } from "node:crypto";

const API_BASE = "https://www.qobuz.com/api.json/0.2";
const PLAYER_LOGIN = "https://play.qobuz.com/login";

function md5(input: string): string {
  return createHash("md5").update(input).digest("hex");
}

/**
 * Scrape the web player's app_id from bundle.js.
 *
 * We only need app_id (not the signed-request secret): reading follows and
 * artist/label releases requires only app_id + a user auth token, and the
 * "play" link we email is just the album page URL, which is never signed.
 */
export async function scrapeAppId(): Promise<string> {
  const loginHtml = await (await fetch(PLAYER_LOGIN)).text();
  const bundleMatch = loginHtml.match(
    /<script src="(\/resources\/[\d.]+-[a-z]\d+\/bundle\.js)"/,
  );
  if (!bundleMatch) throw new Error("Could not locate bundle.js in Qobuz login page");
  const bundleUrl = `https://play.qobuz.com${bundleMatch[1]}`;
  const bundle = await (await fetch(bundleUrl)).text();

  const appIdMatch = bundle.match(/production:\{api:\{appId:"(\d+)"/);
  if (!appIdMatch) throw new Error("Could not extract app_id from bundle.js");
  return appIdMatch[1]!;
}

export interface QobuzSession {
  appId: string;
  authToken: string;
}

export class QobuzClient {
  private constructor(private readonly session: QobuzSession) {}

  static async login(opts: {
    email: string;
    password: string;
    appId?: string;
  }): Promise<QobuzClient> {
    const appId = opts.appId || (await scrapeAppId());
    const url = new URL(`${API_BASE}/user/login`);
    url.searchParams.set("app_id", appId);
    url.searchParams.set("email", opts.email);
    url.searchParams.set("password", md5(opts.password));

    const res = await fetch(url, { headers: { "X-App-Id": appId } });
    if (!res.ok) {
      throw new Error(`Qobuz login failed (${res.status}): ${await res.text()}`);
    }
    const body = (await res.json()) as { user_auth_token?: string };
    if (!body.user_auth_token) throw new Error("Qobuz login returned no auth token");
    return new QobuzClient({ appId, authToken: body.user_auth_token });
  }

  async get<T>(path: string, params: Record<string, string | number>): Promise<T> {
    const url = new URL(`${API_BASE}/${path}`);
    url.searchParams.set("app_id", this.session.appId);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));

    const res = await fetch(url, {
      headers: {
        "X-App-Id": this.session.appId,
        "X-User-Auth-Token": this.session.authToken,
      },
    });
    if (!res.ok) {
      throw new Error(`Qobuz ${path} failed (${res.status}): ${await res.text()}`);
    }
    return (await res.json()) as T;
  }
}
