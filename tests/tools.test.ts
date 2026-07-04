import { beforeAll, describe, expect, it } from "vitest";
import { DDL, setupTempDb } from "./helpers";

setupTempDb();
process.env.MOCK_MODE = "1";

const { db, schema } = await import("@/lib/db");
const { execTool, anthropicTools } = await import("@/lib/agent/tools");
const { sql } = await import("drizzle-orm");

beforeAll(() => {
  for (const stmt of DDL.split(";")) {
    if (stmt.trim()) db.run(sql.raw(stmt));
  }
});

describe("tool executor", () => {
  it("exposes valid Anthropic tool definitions", () => {
    expect(anthropicTools.length).toBeGreaterThanOrEqual(12);
    for (const t of anthropicTools) {
      expect(t.name).toMatch(/^[a-z_]+$/);
      expect(t.input_schema).toHaveProperty("type", "object");
    }
  });

  it("returns is_error for an unknown tool", async () => {
    const r = await execTool("nope", {});
    expect(r.isError).toBe(true);
  });

  it("returns is_error (not a crash) on invalid input", async () => {
    const r = await execTool("log_food", { description: "toast" }); // missing fields
    expect(r.isError).toBe(true);
    expect(r.content).toContain("Invalid input");
  });

  it("logs food and reads it back", async () => {
    const logged = await execTool("log_food", {
      description: "chicken burrito",
      meal_type: "lunch",
      calories: 750,
      protein_g: 45,
      carbs_g: 80,
      fat_g: 22,
      day: "2026-07-04",
    });
    expect(logged.isError).toBe(false);

    const read = await execTool("get_nutrition_log", {
      start_date: "2026-07-04",
      end_date: "2026-07-04",
    });
    expect(read.isError).toBe(false);
    const parsed = JSON.parse(read.content);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.dayTotals[0].calories).toBe(750);
  });

  it("creates and updates goals", async () => {
    const created = await execTool("set_goal", {
      kind: "race",
      description: "Sub-50 10K",
      target_value: "49:59",
      target_date: "2026-10-11",
    });
    expect(created.isError).toBe(false);
    const id = JSON.parse(created.content).created.id;

    const updated = await execTool("update_goal", { id, status: "achieved" });
    expect(JSON.parse(updated.content).updated.status).toBe("achieved");
  });

  it("upserts training plan entries, overwriting a revised day", async () => {
    const first = await execTool("upsert_training_plan", {
      entries: [
        { day: "2026-07-06", workout_type: "interval", description: "6x800m" },
      ],
    });
    expect(first.isError).toBe(false);

    await execTool("upsert_training_plan", {
      entries: [
        { day: "2026-07-06", workout_type: "easy", description: "Easy 7k", planned_distance_km: 7 },
      ],
    });
    const plan = db.select().from(schema.trainingPlan).all();
    expect(plan).toHaveLength(1);
    expect(plan[0].workoutType).toBe("easy");
  });
});
