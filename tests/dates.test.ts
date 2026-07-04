import { describe, expect, it } from "vitest";
import { addDays, syncWindow } from "@/lib/dates";

describe("addDays", () => {
  it("crosses month and year boundaries", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29"); // leap year
  });
});

describe("syncWindow", () => {
  const today = "2026-07-04";

  it("backfills 90 days on first sync", () => {
    expect(syncWindow(null, { today })).toEqual({
      startDay: "2026-04-05",
      endDay: today,
    });
  });

  it("re-fetches a 7-day overlap on incremental sync", () => {
    expect(syncWindow("2026-07-01", { today })).toEqual({
      startDay: "2026-06-24",
      endDay: today,
    });
  });

  it("never starts before the backfill horizon", () => {
    expect(syncWindow("2026-01-01", { today }).startDay).toBe("2026-04-05");
  });

  it("never starts after today", () => {
    expect(syncWindow("2026-08-30", { today }).startDay).toBe(today);
  });
});
