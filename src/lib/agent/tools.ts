import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { nowISO, todayISO } from "@/lib/dates";
import {
  getActivities,
  getGoals,
  getHealthMetrics,
  getNutritionLog,
  getProfile,
  getTrainingPlan,
  searchHistory,
} from "@/lib/db/queries";
import { matchPlanToActivities, syncAll, syncOura, syncStrava } from "@/lib/sync";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD");

interface ToolDef<S extends z.ZodType> {
  name: string;
  description: string;
  schema: S;
  execute: (input: z.infer<S>) => unknown | Promise<unknown>;
}

function tool<S extends z.ZodType>(def: ToolDef<S>): ToolDef<S> {
  return def;
}

const dateRange = z.object({
  start_date: day.describe("Start of the range, YYYY-MM-DD inclusive"),
  end_date: day.describe("End of the range, YYYY-MM-DD inclusive"),
});

const toolDefs = [
  tool({
    name: "get_health_metrics",
    description:
      "Read daily Oura biomarkers (sleep score, readiness score, sleep stage durations, average HRV, resting heart rate, SpO2, stress, steps) for a date range. Call this whenever the user asks about sleep, recovery, readiness, HRV, or when you need recovery context to make a training recommendation.",
    schema: dateRange,
    execute: (i) => getHealthMetrics(i.start_date, i.end_date),
  }),
  tool({
    name: "get_activities",
    description:
      "Read synced Strava activities (distance, pace, heart rate, elevation) for a date range. Call this whenever the user asks about their runs or training history, or when you need recent training load to plan or adjust workouts. Only set include_splits when you need per-km detail for one specific question.",
    schema: dateRange.extend({
      sport_type: z
        .string()
        .optional()
        .describe("Filter by Strava sport type, e.g. 'Run'"),
      include_splits: z.boolean().optional().describe("Include per-km splits JSON"),
    }),
    execute: (i) =>
      getActivities(i.start_date, i.end_date, {
        sportType: i.sport_type,
        includeSplits: i.include_splits,
      }),
  }),
  tool({
    name: "log_food",
    description:
      "Record a meal in the food log. Call this whenever the user describes something they ate or drank — estimate calories and macros yourself from their description, then echo the logged estimate back so they can correct it. Use a 'confidence' note when the description was vague.",
    schema: z.object({
      description: z.string().describe("What was eaten, in the user's words"),
      meal_type: z.enum(["breakfast", "lunch", "dinner", "snack"]),
      calories: z.number().int().min(0),
      protein_g: z.number().min(0),
      carbs_g: z.number().min(0),
      fat_g: z.number().min(0),
      day: day.optional().describe("Defaults to today"),
      confidence: z
        .string()
        .optional()
        .describe("Short note on estimate confidence, e.g. 'portion size assumed'"),
    }),
    execute: (i) => {
      const d = i.day ?? todayISO();
      const inserted = db
        .insert(schema.foodLog)
        .values({
          loggedAt: nowISO(),
          day: d,
          mealType: i.meal_type,
          description: i.description,
          calories: i.calories,
          proteinG: i.protein_g,
          carbsG: i.carbs_g,
          fatG: i.fat_g,
          confidence: i.confidence ?? null,
        })
        .returning()
        .get();
      return { logged: inserted };
    },
  }),
  tool({
    name: "get_nutrition_log",
    description:
      "Read food log entries and per-day calorie/macro totals for a date range. Call this when discussing diet adherence, calorie balance, or when the user asks what they ate.",
    schema: dateRange,
    execute: (i) => getNutritionLog(i.start_date, i.end_date),
  }),
  tool({
    name: "set_goal",
    description:
      "Create a new goal. Call this once the user has agreed on a concrete goal (race + time, target weight, weekly mileage habit). Don't create duplicates — check get_goals first if unsure.",
    schema: z.object({
      kind: z.enum(["race", "weight", "habit", "mileage", "other"]),
      description: z.string().describe("e.g. 'Sub-50 10K at Bay Breeze, Oct 12'"),
      target_value: z.string().optional().describe("e.g. '49:59' or '72 kg'"),
      target_date: day.optional(),
    }),
    execute: (i) => {
      const inserted = db
        .insert(schema.goals)
        .values({
          kind: i.kind,
          description: i.description,
          targetValue: i.target_value ?? null,
          targetDate: i.target_date ?? null,
          status: "active",
          createdAt: nowISO(),
        })
        .returning()
        .get();
      return { created: inserted };
    },
  }),
  tool({
    name: "update_goal",
    description:
      "Update an existing goal's status or details — mark it achieved/abandoned or revise the target. Get the id from get_goals.",
    schema: z.object({
      id: z.number().int(),
      status: z.enum(["active", "achieved", "abandoned"]).optional(),
      description: z.string().optional(),
      target_value: z.string().optional(),
      target_date: day.optional(),
    }),
    execute: (i) => {
      const updated = db
        .update(schema.goals)
        .set({
          ...(i.status ? { status: i.status } : {}),
          ...(i.description ? { description: i.description } : {}),
          ...(i.target_value !== undefined ? { targetValue: i.target_value } : {}),
          ...(i.target_date !== undefined ? { targetDate: i.target_date } : {}),
        })
        .where(eq(schema.goals.id, i.id))
        .returning()
        .get();
      return updated ? { updated } : { error: `no goal with id ${i.id}` };
    },
  }),
  tool({
    name: "get_goals",
    description: "List goals, optionally filtered by status. Active goals drive every recommendation.",
    schema: z.object({
      status: z.enum(["active", "achieved", "abandoned"]).optional(),
    }),
    execute: (i) => getGoals(i.status),
  }),
  tool({
    name: "get_profile",
    description:
      "Read the athlete profile (age, sex, height, weight, base weekly mileage, notes).",
    schema: z.object({}),
    execute: () => getProfile() ?? { error: "profile not set yet" },
  }),
  tool({
    name: "update_profile",
    description:
      "Update athlete profile fields. Call this when the user shares or corrects personal stats (e.g. a new weigh-in — update weight_kg).",
    schema: z.object({
      name: z.string().optional(),
      age: z.number().int().optional(),
      sex: z.string().optional(),
      height_cm: z.number().optional(),
      weight_kg: z.number().optional(),
      weekly_mileage_base_km: z.number().optional(),
      notes: z.string().optional(),
    }),
    execute: (i) => {
      const values = {
        id: 1,
        name: i.name,
        age: i.age,
        sex: i.sex,
        heightCm: i.height_cm,
        weightKg: i.weight_kg,
        weeklyMileageBaseKm: i.weekly_mileage_base_km,
        notes: i.notes,
      };
      const set = Object.fromEntries(
        Object.entries(values).filter(([k, v]) => k !== "id" && v !== undefined),
      );
      const existing = getProfile();
      const row = existing
        ? db
            .update(schema.profile)
            .set(set)
            .where(eq(schema.profile.id, 1))
            .returning()
            .get()
        : db.insert(schema.profile).values(values).returning().get();
      return { profile: row };
    },
  }),
  tool({
    name: "upsert_training_plan",
    description:
      "Write or revise training plan entries, one workout per day (a revised day is overwritten). Call this when creating a plan toward a goal or adjusting upcoming workouts — typically a week at a time.",
    schema: z.object({
      entries: z
        .array(
          z.object({
            day,
            workout_type: z.enum(["easy", "tempo", "interval", "long", "rest", "cross"]),
            description: z.string(),
            planned_distance_km: z.number().nullable().optional(),
          }),
        )
        .min(1)
        .max(60),
    }),
    execute: (i) => {
      for (const e of i.entries) {
        db.insert(schema.trainingPlan)
          .values({
            day: e.day,
            workoutType: e.workout_type,
            description: e.description,
            plannedDistanceKm: e.planned_distance_km ?? null,
            status: "planned",
          })
          .onConflictDoUpdate({
            target: schema.trainingPlan.day,
            set: {
              workoutType: e.workout_type,
              description: e.description,
              plannedDistanceKm: e.planned_distance_km ?? null,
              status: "planned",
              matchedActivityId: null,
            },
          })
          .run();
      }
      matchPlanToActivities();
      return { upserted: i.entries.length };
    },
  }),
  tool({
    name: "get_training_plan",
    description:
      "Read training plan entries for a date range, including completion status (completed entries are matched to Strava activities).",
    schema: dateRange,
    execute: (i) => getTrainingPlan(i.start_date, i.end_date),
  }),
  tool({
    name: "search_history",
    description:
      "Keyword-search past conversation messages and food log descriptions. Call this to recall earlier discussions ('what did we decide about long runs?') or eating patterns.",
    schema: z.object({
      query: z.string().min(2),
      limit: z.number().int().min(1).max(50).optional(),
    }),
    execute: (i) => searchHistory(i.query, i.limit ?? 20),
  }),
  tool({
    name: "trigger_sync",
    description:
      "Pull fresh data from Oura and/or Strava into the local database. Call this when the user mentions a run or last night's sleep that doesn't appear in query results yet.",
    schema: z.object({
      source: z.enum(["oura", "strava", "all"]).optional(),
    }),
    execute: async (i) => {
      if (i.source === "oura") return await syncOura();
      if (i.source === "strava") return await syncStrava();
      return await syncAll();
    },
  }),
];

/** Anthropic-format tool list for the Messages API. */
export const anthropicTools: Anthropic.Tool[] = toolDefs.map((t) => {
  const jsonSchema = z.toJSONSchema(t.schema) as Record<string, unknown>;
  delete jsonSchema.$schema;
  return {
    name: t.name,
    description: t.description,
    input_schema: jsonSchema as Anthropic.Tool.InputSchema,
  };
});

/**
 * Execute a tool call. Returns { content, isError } — validation and executor
 * failures become is_error tool_results rather than exceptions.
 */
export async function execTool(
  name: string,
  input: unknown,
): Promise<{ content: string; isError: boolean }> {
  const def = toolDefs.find((t) => t.name === name);
  if (!def) return { content: `Unknown tool: ${name}`, isError: true };
  const parsed = def.schema.safeParse(input);
  if (!parsed.success) {
    return { content: `Invalid input: ${parsed.error.message}`, isError: true };
  }
  try {
    const result = await def.execute(parsed.data as never);
    return { content: JSON.stringify(result), isError: false };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { content: `Tool failed: ${message}`, isError: true };
  }
}
