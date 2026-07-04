import { and, asc, desc, eq, gte, like, lte, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";

export function getHealthMetrics(startDay: string, endDay: string) {
  return db
    .select({
      day: schema.ouraDaily.day,
      sleepScore: schema.ouraDaily.sleepScore,
      readinessScore: schema.ouraDaily.readinessScore,
      activityScore: schema.ouraDaily.activityScore,
      totalSleepSeconds: schema.ouraDaily.totalSleepSeconds,
      deepSleepSeconds: schema.ouraDaily.deepSleepSeconds,
      remSleepSeconds: schema.ouraDaily.remSleepSeconds,
      avgHrv: schema.ouraDaily.avgHrv,
      restingHr: schema.ouraDaily.restingHr,
      spo2Avg: schema.ouraDaily.spo2Avg,
      stressHighSeconds: schema.ouraDaily.stressHighSeconds,
      steps: schema.ouraDaily.steps,
    })
    .from(schema.ouraDaily)
    .where(and(gte(schema.ouraDaily.day, startDay), lte(schema.ouraDaily.day, endDay)))
    .orderBy(asc(schema.ouraDaily.day))
    .all();
}

export function getActivities(
  startDay: string,
  endDay: string,
  opts: { sportType?: string; includeSplits?: boolean } = {},
) {
  const rows = db
    .select()
    .from(schema.stravaActivities)
    .where(
      and(
        gte(schema.stravaActivities.day, startDay),
        lte(schema.stravaActivities.day, endDay),
        opts.sportType ? eq(schema.stravaActivities.sportType, opts.sportType) : undefined,
      ),
    )
    .orderBy(desc(schema.stravaActivities.day))
    .all();
  return rows.map((r) => ({
    id: r.id,
    day: r.day,
    name: r.name,
    sportType: r.sportType,
    distanceKm: r.distanceM != null ? Math.round(r.distanceM / 10) / 100 : null,
    movingTimeS: r.movingTimeS,
    paceSecPerKm:
      r.distanceM && r.movingTimeS
        ? Math.round(r.movingTimeS / (r.distanceM / 1000))
        : null,
    avgHr: r.avgHr,
    maxHr: r.maxHr,
    elevGainM: r.elevGainM,
    ...(opts.includeSplits ? { splits: r.splitsJson ? JSON.parse(r.splitsJson) : null } : {}),
  }));
}

export function getNutritionLog(startDay: string, endDay: string) {
  const entries = db
    .select()
    .from(schema.foodLog)
    .where(and(gte(schema.foodLog.day, startDay), lte(schema.foodLog.day, endDay)))
    .orderBy(asc(schema.foodLog.loggedAt))
    .all();
  const totals = new Map<
    string,
    { calories: number; proteinG: number; carbsG: number; fatG: number }
  >();
  for (const e of entries) {
    const t = totals.get(e.day) ?? { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 };
    t.calories += e.calories;
    t.proteinG += e.proteinG;
    t.carbsG += e.carbsG;
    t.fatG += e.fatG;
    totals.set(e.day, t);
  }
  return {
    entries,
    dayTotals: [...totals.entries()].map(([day, t]) => ({ day, ...t })),
  };
}

export function getGoals(status?: string) {
  return db
    .select()
    .from(schema.goals)
    .where(status ? eq(schema.goals.status, status) : undefined)
    .orderBy(desc(schema.goals.createdAt))
    .all();
}

export function getProfile() {
  return db.select().from(schema.profile).where(eq(schema.profile.id, 1)).get() ?? null;
}

export function getTrainingPlan(startDay: string, endDay: string) {
  return db
    .select()
    .from(schema.trainingPlan)
    .where(
      and(gte(schema.trainingPlan.day, startDay), lte(schema.trainingPlan.day, endDay)),
    )
    .orderBy(asc(schema.trainingPlan.day))
    .all();
}

export function searchHistory(query: string, limit = 20) {
  const pattern = `%${query}%`;
  const msgs = db
    .select({
      createdAt: schema.messages.createdAt,
      role: schema.messages.role,
      contentJson: schema.messages.contentJson,
    })
    .from(schema.messages)
    .where(like(schema.messages.contentJson, pattern))
    .orderBy(desc(schema.messages.createdAt))
    .limit(limit)
    .all();
  const foods = db
    .select()
    .from(schema.foodLog)
    .where(or(like(schema.foodLog.description, pattern)))
    .orderBy(desc(schema.foodLog.loggedAt))
    .limit(limit)
    .all();
  return {
    messages: msgs.map((m) => ({
      createdAt: m.createdAt,
      role: m.role,
      // Return a text excerpt, not raw content blocks.
      excerpt: extractText(m.contentJson).slice(0, 500),
    })),
    foodEntries: foods,
  };
}

function extractText(contentJson: string): string {
  try {
    const parsed = JSON.parse(contentJson);
    if (typeof parsed === "string") return parsed;
    if (Array.isArray(parsed)) {
      return parsed
        .filter((b) => b?.type === "text")
        .map((b) => b.text)
        .join("\n");
    }
    return "";
  } catch {
    return contentJson;
  }
}

export function getSyncState() {
  return db.select().from(schema.syncState).all();
}

/** Weekly running mileage (actual vs planned) for the trailing N weeks. */
export function getWeeklyMileage(weeks = 12) {
  return db
    .all<{ week: string; actualKm: number | null; plannedKm: number | null }>(sql`
      WITH actual AS (
        SELECT strftime('%Y-%W', day) AS week, SUM(distance_m) / 1000.0 AS actual_km
        FROM strava_activities
        WHERE sport_type IN ('Run', 'TrailRun', 'VirtualRun')
        GROUP BY week
      ),
      planned AS (
        SELECT strftime('%Y-%W', day) AS week, SUM(planned_distance_km) AS planned_km
        FROM training_plan
        GROUP BY week
      )
      SELECT COALESCE(a.week, p.week) AS week,
             a.actual_km AS actualKm,
             p.planned_km AS plannedKm
      FROM actual a
      LEFT JOIN planned p ON a.week = p.week
      ORDER BY week DESC
      LIMIT ${weeks}
    `)
    .reverse();
}
