import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { DDL, setupTempDb } from "./helpers";

setupTempDb();
process.env.STRAVA_CLIENT_ID = "test-client";
process.env.STRAVA_CLIENT_SECRET = "test-secret";

const { db, schema } = await import("@/lib/db");
const { getAccessToken } = await import("@/lib/integrations/strava");
const { sql } = await import("drizzle-orm");
const { eq } = await import("drizzle-orm");

beforeAll(() => {
  for (const stmt of DDL.split(";")) {
    if (stmt.trim()) db.run(sql.raw(stmt));
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Strava token refresh", () => {
  it("throws a clear error when not connected", async () => {
    await expect(getAccessToken()).rejects.toThrow(/not connected/);
  });

  it("returns the stored token while still valid, without a network call", async () => {
    const future = Math.floor(Date.now() / 1000) + 3600;
    db.insert(schema.stravaAuth)
      .values({ id: 1, accessToken: "valid-token", refreshToken: "r1", expiresAt: future })
      .run();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    expect(await getAccessToken()).toBe("valid-token");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refreshes an expiring token and persists the ROTATED refresh token", async () => {
    db.update(schema.stravaAuth)
      .set({ expiresAt: Math.floor(Date.now() / 1000) + 60 }) // inside 5-min window
      .where(eq(schema.stravaAuth.id, 1))
      .run();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: "new-access",
          refresh_token: "r2-rotated",
          expires_at: Math.floor(Date.now() / 1000) + 21600,
        }),
        { status: 200 },
      ),
    );

    expect(await getAccessToken()).toBe("new-access");
    const row = db.select().from(schema.stravaAuth).get();
    expect(row?.refreshToken).toBe("r2-rotated");
  });
});
