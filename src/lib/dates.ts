/** Date helpers. All "day" values are local-time YYYY-MM-DD strings. */

export function toDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayISO(): string {
  return toDay(new Date());
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d + n);
  return toDay(date);
}

export function nowISO(): string {
  return new Date().toISOString();
}

/**
 * Compute the incremental sync window: from `lastSyncedDay` minus an overlap
 * (sources revise recent days) through today, capped at `backfillDays` when
 * there is no previous sync.
 */
export function syncWindow(
  lastSyncedDay: string | null | undefined,
  opts: { overlapDays?: number; backfillDays?: number; today?: string } = {},
): { startDay: string; endDay: string } {
  const { overlapDays = 7, backfillDays = 90 } = opts;
  const today = opts.today ?? todayISO();
  const backfillStart = addDays(today, -backfillDays);
  if (!lastSyncedDay) return { startDay: backfillStart, endDay: today };
  const start = addDays(lastSyncedDay, -overlapDays);
  // Never start before the backfill horizon or after today.
  return {
    startDay: start > today ? today : start < backfillStart ? backfillStart : start,
    endDay: today,
  };
}
