import {
  integer,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

/** One row per calendar day of merged Oura data. */
export const ouraDaily = sqliteTable("oura_daily", {
  day: text("day").primaryKey(), // YYYY-MM-DD
  sleepScore: integer("sleep_score"),
  readinessScore: integer("readiness_score"),
  activityScore: integer("activity_score"),
  totalSleepSeconds: integer("total_sleep_seconds"),
  deepSleepSeconds: integer("deep_sleep_seconds"),
  remSleepSeconds: integer("rem_sleep_seconds"),
  lightSleepSeconds: integer("light_sleep_seconds"),
  avgHrv: real("avg_hrv"),
  restingHr: real("resting_hr"),
  spo2Avg: real("spo2_avg"),
  stressHighSeconds: integer("stress_high_seconds"),
  steps: integer("steps"),
  rawJson: text("raw_json"), // merged raw payloads for anything not columnized
  syncedAt: text("synced_at"),
});

export const stravaActivities = sqliteTable("strava_activities", {
  id: integer("id").primaryKey(), // Strava activity id
  startDate: text("start_date"), // ISO datetime
  day: text("day"), // YYYY-MM-DD local start date
  name: text("name"),
  sportType: text("sport_type"),
  distanceM: real("distance_m"),
  movingTimeS: integer("moving_time_s"),
  elapsedTimeS: integer("elapsed_time_s"),
  avgHr: real("avg_hr"),
  maxHr: real("max_hr"),
  avgSpeedMps: real("avg_speed_mps"),
  elevGainM: real("elev_gain_m"),
  splitsJson: text("splits_json"),
  hrZonesJson: text("hr_zones_json"),
  rawJson: text("raw_json"),
  syncedAt: text("synced_at"),
});

/** Single-row table (id=1) holding rotating Strava OAuth tokens. */
export const stravaAuth = sqliteTable("strava_auth", {
  id: integer("id").primaryKey(),
  accessToken: text("access_token").notNull(),
  refreshToken: text("refresh_token").notNull(),
  expiresAt: integer("expires_at").notNull(), // epoch seconds
});

export const foodLog = sqliteTable("food_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  loggedAt: text("logged_at").notNull(), // ISO datetime
  day: text("day").notNull(), // YYYY-MM-DD
  mealType: text("meal_type").notNull(), // breakfast | lunch | dinner | snack
  description: text("description").notNull(),
  calories: integer("calories").notNull(),
  proteinG: real("protein_g").notNull(),
  carbsG: real("carbs_g").notNull(),
  fatG: real("fat_g").notNull(),
  confidence: text("confidence"), // note about the LLM's estimate
});

export const goals = sqliteTable("goals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(), // race | weight | habit | mileage | other
  description: text("description").notNull(),
  targetValue: text("target_value"),
  targetDate: text("target_date"), // YYYY-MM-DD
  status: text("status").notNull().default("active"), // active | achieved | abandoned
  createdAt: text("created_at").notNull(),
});

/** Single-row table (id=1). */
export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  name: text("name"),
  age: integer("age"),
  sex: text("sex"),
  heightCm: real("height_cm"),
  weightKg: real("weight_kg"),
  weeklyMileageBaseKm: real("weekly_mileage_base_km"),
  notes: text("notes"),
});

export const trainingPlan = sqliteTable("training_plan", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  day: text("day").notNull().unique(), // YYYY-MM-DD, one workout per day
  workoutType: text("workout_type").notNull(), // easy | tempo | interval | long | rest | cross
  description: text("description").notNull(),
  plannedDistanceKm: real("planned_distance_km"),
  status: text("status").notNull().default("planned"), // planned | completed | skipped
  matchedActivityId: integer("matched_activity_id"),
});

export const conversations = sqliteTable("conversations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  conversationId: integer("conversation_id")
    .notNull()
    .references(() => conversations.id),
  role: text("role").notNull(), // user | assistant
  contentJson: text("content_json").notNull(), // full Anthropic content-block array
  createdAt: text("created_at").notNull(),
});

export const briefings = sqliteTable("briefings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  type: text("type").notNull(), // morning | weekly
  forDate: text("for_date").notNull(), // YYYY-MM-DD
  contentMd: text("content_md").notNull(),
  createdAt: text("created_at").notNull(),
  readAt: text("read_at"),
});

export const syncState = sqliteTable("sync_state", {
  source: text("source").primaryKey(), // oura | strava
  lastSyncedDay: text("last_synced_day"),
  lastRunAt: text("last_run_at"),
  lastStatus: text("last_status"), // ok | error
  lastError: text("last_error"),
});
