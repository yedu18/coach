/**
 * Seed the database with 90 days of realistic mock data so the app is
 * demoable without Oura/Strava credentials.
 *
 * Usage: npx tsx scripts/seed.ts
 */
import { eq } from "drizzle-orm";
import { db, schema } from "../src/lib/db";
import { addDays, nowISO, todayISO } from "../src/lib/dates";
import { generateOuraRange, generateStravaRange } from "../src/lib/integrations/mock";
import { matchPlanToActivities } from "../src/lib/sync";

const today = todayISO();
const start = addDays(today, -90);
const syncedAt = nowISO();

// --- Oura + Strava history ---------------------------------------------
const ouraRows = generateOuraRange(start, today);
for (const row of ouraRows) {
  const values = { ...row, syncedAt };
  db.insert(schema.ouraDaily)
    .values(values)
    .onConflictDoUpdate({ target: schema.ouraDaily.day, set: values })
    .run();
}

const stravaRows = generateStravaRange(start, today);
for (const row of stravaRows) {
  const values = { ...row, syncedAt };
  db.insert(schema.stravaActivities)
    .values(values)
    .onConflictDoUpdate({ target: schema.stravaActivities.id, set: values })
    .run();
}

// --- Profile -------------------------------------------------------------
db.insert(schema.profile)
  .values({
    id: 1,
    name: "Yedu",
    age: 27,
    sex: "male",
    heightCm: 178,
    weightKg: 74,
    weeklyMileageBaseKm: 35,
    notes: "Runner. Goals: get faster, improve body composition.",
  })
  .onConflictDoNothing()
  .run();

// --- This week's training plan (Mon-Sun) ---------------------------------
const [y, m, d] = today.split("-").map(Number);
const weekday = new Date(y, m - 1, d).getDay(); // 0=Sun
const monday = addDays(today, weekday === 0 ? -6 : 1 - weekday);
const week: Array<[number, string, string, number | null]> = [
  [0, "rest", "Rest day. Mobility + 10 min core.", null],
  [1, "interval", "6 x 800m @ 5K effort, 400m jog recovery. WU/CD 2km each.", 10],
  [2, "easy", "Easy aerobic run, conversational pace.", 7],
  [3, "tempo", "20 min @ threshold inside a steady run.", 9],
  [4, "rest", "Rest day. Optional 20 min walk.", null],
  [5, "easy", "Easy run + 4 strides.", 6],
  [6, "long", "Long run, easy effort throughout.", 16],
];
for (const [offset, workoutType, description, km] of week) {
  const day = addDays(monday, offset);
  db.insert(schema.trainingPlan)
    .values({ day, workoutType, description, plannedDistanceKm: km, status: "planned" })
    .onConflictDoUpdate({
      target: schema.trainingPlan.day,
      set: { workoutType, description, plannedDistanceKm: km },
    })
    .run();
}
matchPlanToActivities();

// --- A few days of food log ----------------------------------------------
const meals: Array<[number, string, string, string, number, number, number, number]> = [
  [-2, "08:10", "breakfast", "Oatmeal with banana, peanut butter and milk", 520, 18, 78, 16],
  [-2, "12:45", "lunch", "Chicken burrito bowl with rice, beans, salsa", 750, 45, 85, 22],
  [-2, "19:30", "dinner", "Salmon, roasted potatoes, broccoli", 680, 42, 55, 28],
  [-1, "08:00", "breakfast", "Greek yogurt with granola and berries", 430, 24, 55, 12],
  [-1, "13:00", "lunch", "Turkey sandwich, apple, string cheese", 610, 35, 65, 20],
  [-1, "16:00", "snack", "Protein shake", 200, 30, 8, 4],
  [-1, "19:45", "dinner", "Chicken stir fry with rice", 720, 40, 80, 22],
  [0, "08:15", "breakfast", "Scrambled eggs on toast with avocado", 540, 25, 40, 30],
];
const existingSeededMeals = db
  .select()
  .from(schema.foodLog)
  .where(eq(schema.foodLog.confidence, "seeded"))
  .all();
if (existingSeededMeals.length === 0) {
  for (const [offset, time, mealType, description, calories, protein, carbs, fat] of meals) {
    const day = addDays(today, offset);
    db.insert(schema.foodLog)
      .values({
        loggedAt: `${day}T${time}:00`,
        day,
        mealType,
        description,
        calories,
        proteinG: protein,
        carbsG: carbs,
        fatG: fat,
        confidence: "seeded",
      })
      .run();
  }
}

// --- Sync state ------------------------------------------------------------
for (const source of ["oura", "strava"] as const) {
  const values = {
    source,
    lastSyncedDay: today,
    lastRunAt: syncedAt,
    lastStatus: "ok",
    lastError: null,
  };
  db.insert(schema.syncState)
    .values(values)
    .onConflictDoUpdate({ target: schema.syncState.source, set: values })
    .run();
}

console.log(
  `Seeded ${ouraRows.length} Oura days, ${stravaRows.length} activities, ` +
    `7 plan entries, ${meals.length} food log entries.`,
);
