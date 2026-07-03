import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(__dirname, "..");
export const DATA_DIR = join(ROOT, "data");

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

function optional(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

export interface Config {
  qobuz: {
    email: string;
    password: string;
    /** Optional override; scraped from the web player if absent. */
    appId: string;
  };
  email: {
    resendApiKey: string;
    from: string;
    to: string;
  };
  /** Only consider releases whose date falls within this many days of now. */
  lookbackDays: number;
  /** Populate state without emailing. Use on first run to avoid a back-catalog blast. */
  seedOnly: boolean;
  /** Run the full pipeline but skip the send. */
  dryRun: boolean;
}

export function loadConfig(): Config {
  return {
    qobuz: {
      email: required("QOBUZ_EMAIL"),
      password: required("QOBUZ_PASSWORD"),
      appId: optional("QOBUZ_APP_ID"),
    },
    email: {
      resendApiKey: required("RESEND_API_KEY"),
      from: required("DIGEST_FROM"),
      to: required("DIGEST_TO"),
    },
    lookbackDays: Number(optional("LOOKBACK_DAYS", "30")),
    seedOnly: optional("SEED_ONLY") === "true",
    dryRun: optional("DRY_RUN") === "true",
  };
}

export interface FollowedLabel {
  id: number;
  name: string;
}

/** Labels are not exposed by the Qobuz favorites API, so they are curated by hand. */
export async function loadLabels(): Promise<FollowedLabel[]> {
  try {
    const raw = await readFile(join(DATA_DIR, "labels.json"), "utf8");
    const parsed = JSON.parse(raw) as FollowedLabel[];
    return parsed.filter((l) => typeof l.id === "number");
  } catch {
    return [];
  }
}
