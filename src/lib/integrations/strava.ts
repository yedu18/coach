import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { toDay } from "@/lib/dates";
import type { StravaActivityRow, StravaProvider } from "./types";

const STRAVA_BASE = "https://www.strava.com/api/v3";
const RUN_TYPES = new Set(["Run", "TrailRun", "VirtualRun"]);
/** Rate-limit safety: cap per-activity detail fetches per sync run. */
const MAX_DETAIL_FETCHES = 80;

export function stravaAuthorizeUrl(): string {
  const clientId = process.env.STRAVA_CLIENT_ID;
  if (!clientId) throw new Error("STRAVA_CLIENT_ID is not set");
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  const url = new URL("https://www.strava.com/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", `${appUrl}/api/strava/callback`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("approval_prompt", "auto");
  url.searchParams.set("scope", "activity:read_all");
  return url.toString();
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_at: number;
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const clientId = process.env.STRAVA_CLIENT_ID;
  const clientSecret = process.env.STRAVA_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET are not set");
  }
  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      ...params,
    }),
  });
  if (!res.ok) {
    throw new Error(`Strava token request failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as TokenResponse;
}

export async function exchangeAuthorizationCode(code: string): Promise<void> {
  const tokens = await tokenRequest({ code, grant_type: "authorization_code" });
  saveTokens(tokens);
}

function saveTokens(tokens: TokenResponse): void {
  db.insert(schema.stravaAuth)
    .values({
      id: 1,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt: tokens.expires_at,
    })
    .onConflictDoUpdate({
      target: schema.stravaAuth.id,
      set: {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        expiresAt: tokens.expires_at,
      },
    })
    .run();
}

export function isStravaConnected(): boolean {
  return (
    db.select().from(schema.stravaAuth).where(eq(schema.stravaAuth.id, 1)).get() !==
    undefined
  );
}

/**
 * Return a valid access token, refreshing (and persisting the rotated
 * refresh token) when the current one expires within 5 minutes.
 */
export async function getAccessToken(): Promise<string> {
  const auth = db
    .select()
    .from(schema.stravaAuth)
    .where(eq(schema.stravaAuth.id, 1))
    .get();
  if (!auth) {
    throw new Error("Strava is not connected. Visit /api/strava/connect first.");
  }
  const nowS = Math.floor(Date.now() / 1000);
  if (auth.expiresAt > nowS + 300) return auth.accessToken;
  const tokens = await tokenRequest({
    refresh_token: auth.refreshToken,
    grant_type: "refresh_token",
  });
  saveTokens(tokens);
  return tokens.access_token;
}

/* Minimal shapes of the Strava payloads we read. */
interface SummaryActivity {
  id: number;
  name: string;
  sport_type: string;
  start_date: string;
  start_date_local: string;
  distance: number;
  moving_time: number;
  elapsed_time: number;
  average_heartrate?: number;
  max_heartrate?: number;
  average_speed?: number;
  total_elevation_gain?: number;
}
interface DetailedActivity extends SummaryActivity {
  splits_metric?: unknown[];
}

async function stravaGet<T>(path: string, accessToken: string): Promise<T> {
  const res = await fetch(`${STRAVA_BASE}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Strava GET ${path} failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class StravaClient implements StravaProvider {
  async fetchActivities(afterDay: string): Promise<StravaActivityRow[]> {
    const accessToken = await getAccessToken();
    const afterEpoch = Math.floor(new Date(`${afterDay}T00:00:00`).getTime() / 1000);

    const summaries: SummaryActivity[] = [];
    for (let page = 1; ; page++) {
      const batch = await stravaGet<SummaryActivity[]>(
        `/athlete/activities?after=${afterEpoch}&per_page=200&page=${page}`,
        accessToken,
      );
      summaries.push(...batch);
      if (batch.length < 200) break;
    }

    const rows: StravaActivityRow[] = [];
    let detailFetches = 0;
    for (const s of summaries) {
      let splitsJson: string | null = null;
      let raw: SummaryActivity | DetailedActivity = s;
      // Splits are only worth a detail call for runs, and we cap calls to
      // stay well inside Strava's 100 req / 15 min limit.
      if (RUN_TYPES.has(s.sport_type) && detailFetches < MAX_DETAIL_FETCHES) {
        try {
          const detail = await stravaGet<DetailedActivity>(`/activities/${s.id}`, accessToken);
          splitsJson = detail.splits_metric ? JSON.stringify(detail.splits_metric) : null;
          raw = detail;
          detailFetches++;
          await sleep(250);
        } catch {
          // Summary data is still useful if the detail call fails.
        }
      }
      rows.push({
        id: s.id,
        startDate: s.start_date,
        day: toDay(new Date(s.start_date_local.replace("Z", ""))),
        name: s.name,
        sportType: s.sport_type,
        distanceM: s.distance,
        movingTimeS: s.moving_time,
        elapsedTimeS: s.elapsed_time,
        avgHr: s.average_heartrate ?? null,
        maxHr: s.max_heartrate ?? null,
        avgSpeedMps: s.average_speed ?? null,
        elevGainM: s.total_elevation_gain ?? null,
        splitsJson,
        hrZonesJson: null,
        rawJson: JSON.stringify(raw),
      });
    }
    return rows;
  }
}
