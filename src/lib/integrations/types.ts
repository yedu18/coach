/** Row shapes produced by integration clients, consumed by the sync layer. */

export interface OuraDailyRow {
  day: string; // YYYY-MM-DD
  sleepScore: number | null;
  readinessScore: number | null;
  activityScore: number | null;
  totalSleepSeconds: number | null;
  deepSleepSeconds: number | null;
  remSleepSeconds: number | null;
  lightSleepSeconds: number | null;
  avgHrv: number | null;
  restingHr: number | null;
  spo2Avg: number | null;
  stressHighSeconds: number | null;
  steps: number | null;
  rawJson: string | null;
}

export interface StravaActivityRow {
  id: number;
  startDate: string; // ISO datetime
  day: string; // YYYY-MM-DD
  name: string;
  sportType: string;
  distanceM: number;
  movingTimeS: number;
  elapsedTimeS: number;
  avgHr: number | null;
  maxHr: number | null;
  avgSpeedMps: number | null;
  elevGainM: number | null;
  splitsJson: string | null;
  hrZonesJson: string | null;
  rawJson: string | null;
}

export interface OuraProvider {
  fetchDaily(startDay: string, endDay: string): Promise<OuraDailyRow[]>;
}

export interface StravaProvider {
  /** Fetch activities that started after the given day (inclusive). */
  fetchActivities(afterDay: string): Promise<StravaActivityRow[]>;
}
