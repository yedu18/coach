import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { nowISO, syncWindow, todayISO } from "@/lib/dates";
import { MockOuraClient, MockStravaClient } from "@/lib/integrations/mock";
import { OuraClient } from "@/lib/integrations/oura";
import { isStravaConnected, StravaClient } from "@/lib/integrations/strava";
import type { OuraProvider, StravaProvider } from "@/lib/integrations/types";

export type SyncSource = "oura" | "strava";

export interface SyncResult {
  source: SyncSource;
  status: "ok" | "error" | "skipped";
  rows: number;
  error?: string;
}

const mockMode = () => process.env.MOCK_MODE === "1";

function ouraProvider(): OuraProvider {
  return mockMode() ? new MockOuraClient() : new OuraClient();
}
function stravaProvider(): StravaProvider {
  return mockMode() ? new MockStravaClient() : new StravaClient();
}

function getLastSyncedDay(source: SyncSource): string | null {
  const row = db
    .select()
    .from(schema.syncState)
    .where(eq(schema.syncState.source, source))
    .get();
  return row?.lastSyncedDay ?? null;
}

function recordSync(source: SyncSource, status: "ok" | "error", error?: string): void {
  const values = {
    source,
    lastSyncedDay: status === "ok" ? todayISO() : getLastSyncedDay(source),
    lastRunAt: nowISO(),
    lastStatus: status,
    lastError: error ?? null,
  };
  db.insert(schema.syncState)
    .values(values)
    .onConflictDoUpdate({ target: schema.syncState.source, set: values })
    .run();
}

export async function syncOura(): Promise<SyncResult> {
  if (!mockMode() && !process.env.OURA_PAT) {
    return { source: "oura", status: "skipped", rows: 0, error: "OURA_PAT not set" };
  }
  try {
    const { startDay, endDay } = syncWindow(getLastSyncedDay("oura"));
    const rows = await ouraProvider().fetchDaily(startDay, endDay);
    const syncedAt = nowISO();
    for (const row of rows) {
      const values = { ...row, syncedAt };
      db.insert(schema.ouraDaily)
        .values(values)
        .onConflictDoUpdate({ target: schema.ouraDaily.day, set: values })
        .run();
    }
    recordSync("oura", "ok");
    return { source: "oura", status: "ok", rows: rows.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    recordSync("oura", "error", message);
    return { source: "oura", status: "error", rows: 0, error: message };
  }
}

export async function syncStrava(): Promise<SyncResult> {
  if (!mockMode() && !isStravaConnected()) {
    return {
      source: "strava",
      status: "skipped",
      rows: 0,
      error: "Strava not connected",
    };
  }
  try {
    const { startDay } = syncWindow(getLastSyncedDay("strava"));
    const rows = await stravaProvider().fetchActivities(startDay);
    const syncedAt = nowISO();
    for (const row of rows) {
      const values = { ...row, syncedAt };
      db.insert(schema.stravaActivities)
        .values(values)
        .onConflictDoUpdate({ target: schema.stravaActivities.id, set: values })
        .run();
    }
    matchPlanToActivities();
    recordSync("strava", "ok");
    return { source: "strava", status: "ok", rows: rows.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    recordSync("strava", "error", message);
    return { source: "strava", status: "error", rows: 0, error: message };
  }
}

/** Mark planned run workouts completed when a run exists on that day. */
export function matchPlanToActivities(): void {
  const planned = db
    .select()
    .from(schema.trainingPlan)
    .where(eq(schema.trainingPlan.status, "planned"))
    .all();
  for (const p of planned) {
    if (p.workoutType === "rest") continue;
    const activity = db
      .select()
      .from(schema.stravaActivities)
      .where(eq(schema.stravaActivities.day, p.day))
      .get();
    if (activity) {
      db.update(schema.trainingPlan)
        .set({ status: "completed", matchedActivityId: activity.id })
        .where(eq(schema.trainingPlan.id, p.id))
        .run();
    }
  }
}

export async function syncAll(): Promise<SyncResult[]> {
  return [await syncOura(), await syncStrava()];
}
