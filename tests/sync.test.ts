import { beforeAll, describe, expect, it } from "vitest";
import { DDL, setupTempDb } from "./helpers";

// Env must be set before the db singleton is created on first import.
setupTempDb();
process.env.MOCK_MODE = "1";

const { db, schema } = await import("@/lib/db");
const { syncAll } = await import("@/lib/sync");
const { sql } = await import("drizzle-orm");

beforeAll(() => {
  for (const stmt of DDL.split(";")) {
    if (stmt.trim()) db.run(sql.raw(stmt));
  }
});

describe("sync (mock providers)", () => {
  it("populates tables and is idempotent", async () => {
    const r1 = await syncAll();
    expect(r1.every((r) => r.status === "ok")).toBe(true);

    const oura1 = db.select().from(schema.ouraDaily).all().length;
    const strava1 = db.select().from(schema.stravaActivities).all().length;
    expect(oura1).toBe(91); // 90-day backfill inclusive
    expect(strava1).toBeGreaterThan(30);

    const r2 = await syncAll();
    expect(r2.every((r) => r.status === "ok")).toBe(true);
    expect(db.select().from(schema.ouraDaily).all().length).toBe(oura1);
    expect(db.select().from(schema.stravaActivities).all().length).toBe(strava1);
  });

  it("records sync state", async () => {
    const state = db.select().from(schema.syncState).all();
    expect(state.map((s) => s.source).sort()).toEqual(["oura", "strava"]);
    expect(state.every((s) => s.lastStatus === "ok")).toBe(true);
  });
});
