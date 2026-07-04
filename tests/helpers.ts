import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Point the app at a fresh temp SQLite DB and create the schema.
 * Must be called before importing any module that touches "@/lib/db".
 */
export function setupTempDb(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "coach-test-"));
  const dbPath = path.join(dir, "test.db");
  process.env.DATABASE_PATH = dbPath;
  return dbPath;
}

/** DDL mirroring src/lib/db/schema.ts for the tables tests touch. */
export const DDL = `
CREATE TABLE IF NOT EXISTS oura_daily (
  day TEXT PRIMARY KEY, sleep_score INTEGER, readiness_score INTEGER,
  activity_score INTEGER, total_sleep_seconds INTEGER, deep_sleep_seconds INTEGER,
  rem_sleep_seconds INTEGER, light_sleep_seconds INTEGER, avg_hrv REAL,
  resting_hr REAL, spo2_avg REAL, stress_high_seconds INTEGER, steps INTEGER,
  raw_json TEXT, synced_at TEXT
);
CREATE TABLE IF NOT EXISTS strava_activities (
  id INTEGER PRIMARY KEY, start_date TEXT, day TEXT, name TEXT, sport_type TEXT,
  distance_m REAL, moving_time_s INTEGER, elapsed_time_s INTEGER, avg_hr REAL,
  max_hr REAL, avg_speed_mps REAL, elev_gain_m REAL, splits_json TEXT,
  hr_zones_json TEXT, raw_json TEXT, synced_at TEXT
);
CREATE TABLE IF NOT EXISTS strava_auth (
  id INTEGER PRIMARY KEY, access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS food_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, logged_at TEXT NOT NULL, day TEXT NOT NULL,
  meal_type TEXT NOT NULL, description TEXT NOT NULL, calories INTEGER NOT NULL,
  protein_g REAL NOT NULL, carbs_g REAL NOT NULL, fat_g REAL NOT NULL, confidence TEXT
);
CREATE TABLE IF NOT EXISTS goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, description TEXT NOT NULL,
  target_value TEXT, target_date TEXT, status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS profile (
  id INTEGER PRIMARY KEY, name TEXT, age INTEGER, sex TEXT, height_cm REAL,
  weight_kg REAL, weekly_mileage_base_km REAL, notes TEXT
);
CREATE TABLE IF NOT EXISTS training_plan (
  id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL UNIQUE,
  workout_type TEXT NOT NULL, description TEXT NOT NULL, planned_distance_km REAL,
  status TEXT NOT NULL DEFAULT 'planned', matched_activity_id INTEGER
);
CREATE TABLE IF NOT EXISTS conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER NOT NULL,
  role TEXT NOT NULL, content_json TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sync_state (
  source TEXT PRIMARY KEY, last_synced_day TEXT, last_run_at TEXT,
  last_status TEXT, last_error TEXT
);
`;
