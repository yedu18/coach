import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

export type DB = BetterSQLite3Database<typeof schema>;

function createDb(): DB {
  const dbPath = process.env.DATABASE_PATH ?? "./data/coach.db";
  fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  const sqlite = new Database(dbPath);
  sqlite.pragma("journal_mode = WAL");
  return drizzle(sqlite, { schema });
}

// Survive Next.js dev hot reloads without piling up connections.
const globalForDb = globalThis as unknown as { __coachDb?: DB };

export const db: DB = globalForDb.__coachDb ?? createDb();
globalForDb.__coachDb = db;

export * as schema from "./schema";
