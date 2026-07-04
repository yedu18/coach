import { addDays } from "@/lib/dates";
import type {
  OuraDailyRow,
  OuraProvider,
  StravaActivityRow,
  StravaProvider,
} from "./types";

/**
 * Deterministic mock data so the whole pipeline (sync -> DB -> dashboard ->
 * agent -> briefings) is demoable without Oura/Strava credentials.
 */

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function daySeed(day: string): number {
  let h = 2166136261;
  for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Per-day generated metrics. Recovery quality drives both HRV and sleep
 * score so trends look correlated, the way real data does.
 */
export function generateOuraDay(day: string): OuraDailyRow {
  const rnd = mulberry32(daySeed(day));
  const quality = rnd(); // 0 = rough night, 1 = great night
  const sleepScore = Math.round(60 + quality * 35 + rnd() * 4);
  const totalSleep = Math.round((6 + quality * 2 + rnd() * 0.5) * 3600);
  const deep = Math.round(totalSleep * (0.13 + quality * 0.08));
  const rem = Math.round(totalSleep * (0.18 + quality * 0.06));
  return {
    day,
    sleepScore: clamp(sleepScore, 40, 99),
    readinessScore: clamp(Math.round(58 + quality * 38 + rnd() * 4), 40, 99),
    activityScore: clamp(Math.round(70 + rnd() * 25), 40, 99),
    totalSleepSeconds: totalSleep,
    deepSleepSeconds: deep,
    remSleepSeconds: rem,
    lightSleepSeconds: totalSleep - deep - rem,
    avgHrv: Math.round(38 + quality * 30 + rnd() * 6),
    restingHr: Math.round(60 - quality * 8 + rnd() * 3),
    spo2Avg: Math.round((96 + rnd() * 2.5) * 10) / 10,
    stressHighSeconds: Math.round((1 - quality) * 3 * 3600 * rnd()),
    steps: Math.round(6000 + rnd() * 8000),
    rawJson: null,
  };
}

export function generateOuraRange(startDay: string, endDay: string): OuraDailyRow[] {
  const rows: OuraDailyRow[] = [];
  for (let d = startDay; d <= endDay; d = addDays(d, 1)) rows.push(generateOuraDay(d));
  return rows;
}

const RUN_NAMES = [
  "Morning Run",
  "Easy Run",
  "Tempo Tuesday",
  "Lunch Run",
  "Long Run",
  "Interval Session",
  "Recovery Jog",
];

/**
 * ~4 runs per week: quality on Tue/Thu, easy Sat, long Sun.
 * Activity id is derived from the day so re-syncs are idempotent.
 */
export function generateStravaRange(startDay: string, endDay: string): StravaActivityRow[] {
  const rows: StravaActivityRow[] = [];
  for (let d = startDay; d <= endDay; d = addDays(d, 1)) {
    const [y, m, dd] = d.split("-").map(Number);
    const weekday = new Date(y, m - 1, dd).getDay(); // 0=Sun
    if (![0, 2, 4, 6].includes(weekday)) continue;
    const rnd = mulberry32(daySeed(d) ^ 0x5eed);
    if (rnd() < 0.12) continue; // occasionally skip a run

    const isLong = weekday === 0;
    const isQuality = weekday === 2 || weekday === 4;
    const distanceKm = isLong
      ? 14 + rnd() * 6
      : isQuality
        ? 8 + rnd() * 3
        : 5 + rnd() * 3;
    // easy ~ 5:50/km, quality ~ 4:40/km, long ~ 5:30/km
    const paceSecPerKm = isQuality ? 280 + rnd() * 25 : isLong ? 330 + rnd() * 25 : 350 + rnd() * 30;
    const movingTime = Math.round(distanceKm * paceSecPerKm);
    const avgHr = Math.round(isQuality ? 158 + rnd() * 10 : 138 + rnd() * 12);
    const startDate = `${d}T06:45:00Z`;
    rows.push({
      id: Number(d.replaceAll("-", "")), // stable per-day id
      startDate,
      day: d,
      name: RUN_NAMES[Math.floor(rnd() * RUN_NAMES.length)],
      sportType: "Run",
      distanceM: Math.round(distanceKm * 1000),
      movingTimeS: movingTime,
      elapsedTimeS: movingTime + Math.round(rnd() * 120),
      avgHr,
      maxHr: avgHr + Math.round(10 + rnd() * 15),
      avgSpeedMps: Math.round((1000 / paceSecPerKm) * 100) / 100,
      elevGainM: Math.round(rnd() * (isLong ? 220 : 90)),
      splitsJson: null,
      hrZonesJson: null,
      rawJson: null,
    });
  }
  return rows;
}

export class MockOuraClient implements OuraProvider {
  async fetchDaily(startDay: string, endDay: string): Promise<OuraDailyRow[]> {
    return generateOuraRange(startDay, endDay);
  }
}

export class MockStravaClient implements StravaProvider {
  async fetchActivities(afterDay: string): Promise<StravaActivityRow[]> {
    const end = new Date();
    end.setHours(0, 0, 0, 0);
    const endDay = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`;
    return generateStravaRange(afterDay, endDay);
  }
}
