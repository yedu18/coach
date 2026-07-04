import type { OuraDailyRow, OuraProvider } from "./types";

const OURA_BASE = "https://api.ouraring.com/v2/usercollection";

interface OuraPage<T> {
  data: T[];
  next_token: string | null;
}

async function fetchCollection<T>(
  endpoint: string,
  startDay: string,
  endDay: string,
): Promise<T[]> {
  const pat = process.env.OURA_PAT;
  if (!pat) throw new Error("OURA_PAT is not set");
  const items: T[] = [];
  let nextToken: string | null = null;
  do {
    const url = new URL(`${OURA_BASE}/${endpoint}`);
    url.searchParams.set("start_date", startDay);
    url.searchParams.set("end_date", endDay);
    if (nextToken) url.searchParams.set("next_token", nextToken);
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${pat}` },
    });
    if (!res.ok) {
      throw new Error(`Oura ${endpoint} failed: ${res.status} ${await res.text()}`);
    }
    const page = (await res.json()) as OuraPage<T>;
    items.push(...page.data);
    nextToken = page.next_token;
  } while (nextToken);
  return items;
}

/* Minimal shapes of the Oura v2 payloads we read. */
interface DailyScore {
  day: string;
  score: number | null;
}
interface DailyActivity extends DailyScore {
  steps: number | null;
}
interface SleepSession {
  day: string;
  type: string; // long_sleep | sleep | late_nap | ...
  total_sleep_duration: number | null;
  deep_sleep_duration: number | null;
  rem_sleep_duration: number | null;
  light_sleep_duration: number | null;
  average_hrv: number | null;
  lowest_heart_rate: number | null;
}
interface DailySpo2 {
  day: string;
  spo2_percentage: { average: number | null } | null;
}
interface DailyStress {
  day: string;
  stress_high: number | null;
  day_summary: string | null;
}

export class OuraClient implements OuraProvider {
  async fetchDaily(startDay: string, endDay: string): Promise<OuraDailyRow[]> {
    const [dailySleep, readiness, activity, sleepSessions, spo2, stress] =
      await Promise.all([
        fetchCollection<DailyScore>("daily_sleep", startDay, endDay),
        fetchCollection<DailyScore>("daily_readiness", startDay, endDay),
        fetchCollection<DailyActivity>("daily_activity", startDay, endDay),
        fetchCollection<SleepSession>("sleep", startDay, endDay),
        fetchCollection<DailySpo2>("daily_spo2", startDay, endDay),
        fetchCollection<DailyStress>("daily_stress", startDay, endDay),
      ]);

    const days = new Map<string, OuraDailyRow>();
    const row = (day: string): OuraDailyRow => {
      let r = days.get(day);
      if (!r) {
        r = {
          day,
          sleepScore: null,
          readinessScore: null,
          activityScore: null,
          totalSleepSeconds: null,
          deepSleepSeconds: null,
          remSleepSeconds: null,
          lightSleepSeconds: null,
          avgHrv: null,
          restingHr: null,
          spo2Avg: null,
          stressHighSeconds: null,
          steps: null,
          rawJson: null,
        };
        days.set(day, r);
      }
      return r;
    };

    for (const d of dailySleep) row(d.day).sleepScore = d.score;
    for (const d of readiness) row(d.day).readinessScore = d.score;
    for (const d of activity) {
      const r = row(d.day);
      r.activityScore = d.score;
      r.steps = d.steps;
    }
    // Multiple sessions per day are possible (naps); keep the main sleep —
    // the longest session, preferring type long_sleep.
    const mainSleep = new Map<string, SleepSession>();
    for (const s of sleepSessions) {
      const cur = mainSleep.get(s.day);
      const better =
        !cur ||
        (s.type === "long_sleep" && cur.type !== "long_sleep") ||
        (s.type === cur.type &&
          (s.total_sleep_duration ?? 0) > (cur.total_sleep_duration ?? 0));
      if (better) mainSleep.set(s.day, s);
    }
    for (const [day, s] of mainSleep) {
      const r = row(day);
      r.totalSleepSeconds = s.total_sleep_duration;
      r.deepSleepSeconds = s.deep_sleep_duration;
      r.remSleepSeconds = s.rem_sleep_duration;
      r.lightSleepSeconds = s.light_sleep_duration;
      r.avgHrv = s.average_hrv;
      r.restingHr = s.lowest_heart_rate;
    }
    for (const d of spo2) row(d.day).spo2Avg = d.spo2_percentage?.average ?? null;
    for (const d of stress) row(d.day).stressHighSeconds = d.stress_high;

    return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
  }
}
