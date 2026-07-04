import Link from "next/link";
import { addDays, todayISO } from "@/lib/dates";
import {
  getActivities,
  getHealthMetrics,
  getNutritionLog,
  getSyncState,
  getTrainingPlan,
  getWeeklyMileage,
} from "@/lib/db/queries";
import { isStravaConnected } from "@/lib/integrations/strava";
import SleepChart from "@/components/dashboard/SleepChart";
import ScoresChart from "@/components/dashboard/ScoresChart";
import RecoveryCharts from "@/components/dashboard/RecoveryCharts";
import TrainingLoadChart from "@/components/dashboard/TrainingLoadChart";
import NutritionChart from "@/components/dashboard/NutritionChart";
import SyncBar from "@/components/dashboard/SyncBar";
import { formatDuration, formatPace } from "@/components/dashboard/viz";

export const dynamic = "force-dynamic";

const avg = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

function Card({
  title,
  children,
  className = "",
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 ${className}`}>
      <h2 className="mb-3 text-sm font-medium text-zinc-300">{title}</h2>
      {children}
    </section>
  );
}

function Tile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string | null;
}) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-zinc-500">{sub}</p>}
    </div>
  );
}

export default function DashboardPage() {
  const today = todayISO();
  const metrics30 = getHealthMetrics(addDays(today, -30), today);
  const latest = metrics30[metrics30.length - 1];

  const last7 = metrics30.filter((m) => m.day > addDays(today, -7));
  const prev7 = metrics30.filter(
    (m) => m.day > addDays(today, -14) && m.day <= addDays(today, -7),
  );
  const hrv7 = avg(last7.map((m) => m.avgHrv).filter((v): v is number => v != null));
  const hrvPrev = avg(prev7.map((m) => m.avgHrv).filter((v): v is number => v != null));
  const hrvDelta =
    hrv7 != null && hrvPrev != null ? Math.round((hrv7 - hrvPrev) * 10) / 10 : null;
  const rhr7 = avg(last7.map((m) => m.restingHr).filter((v): v is number => v != null));

  const weekday = new Date().getDay();
  const monday = addDays(today, weekday === 0 ? -6 : 1 - weekday);
  const weekRuns = getActivities(monday, today, { sportType: "Run" });
  const weekKm = weekRuns.reduce((a, r) => a + (r.distanceKm ?? 0), 0);
  const weekPlan = getTrainingPlan(monday, addDays(monday, 6));
  const weekPlannedKm = weekPlan.reduce((a, p) => a + (p.plannedDistanceKm ?? 0), 0);

  const sleepData = metrics30.map((m) => ({
    day: m.day,
    deepH: m.deepSleepSeconds != null ? m.deepSleepSeconds / 3600 : null,
    remH: m.remSleepSeconds != null ? m.remSleepSeconds / 3600 : null,
    lightH:
      m.totalSleepSeconds != null && m.deepSleepSeconds != null && m.remSleepSeconds != null
        ? (m.totalSleepSeconds - m.deepSleepSeconds - m.remSleepSeconds) / 3600
        : null,
  }));
  const scoreData = metrics30.map((m) => ({
    day: m.day,
    sleepScore: m.sleepScore,
    readinessScore: m.readinessScore,
  }));
  const recoveryData = metrics30.map((m) => ({
    day: m.day,
    avgHrv: m.avgHrv,
    restingHr: m.restingHr,
  }));

  const load = getWeeklyMileage(12).map((w) => ({
    week: w.week,
    actualKm: w.actualKm != null ? Math.round(w.actualKm * 10) / 10 : null,
    plannedKm: w.plannedKm,
  }));

  const nutrition = getNutritionLog(addDays(today, -14), today).dayTotals.map((t) => ({
    day: t.day,
    proteinG: t.proteinG,
    carbsG: t.carbsG,
    fatG: t.fatG,
    calories: t.calories,
  }));

  const recentRuns = getActivities(addDays(today, -60), today, { sportType: "Run" }).slice(0, 10);

  const statusColor: Record<string, string> = {
    completed: "border-emerald-800 bg-emerald-950/40 text-emerald-300",
    planned: "border-zinc-700 bg-zinc-900 text-zinc-300",
    skipped: "border-red-900 bg-red-950/40 text-red-300",
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <SyncBar
          syncState={getSyncState()}
          stravaConnected={isStravaConnected()}
          mockMode={process.env.MOCK_MODE === "1"}
        />
      </div>

      {metrics30.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
          <p className="mb-2 text-base text-zinc-300">No data yet.</p>
          <p>
            Add credentials to .env.local and hit &ldquo;Sync now&rdquo;, or run{" "}
            <code className="rounded bg-zinc-900 px-1.5 py-0.5">npx tsx scripts/seed.ts</code>{" "}
            for demo data. Then{" "}
            <Link className="text-emerald-400 underline" href="/chat">
              talk to your coach
            </Link>
            .
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Tile
              label="Last night's sleep"
              value={latest?.sleepScore != null ? String(latest.sleepScore) : "–"}
              sub={formatDuration(latest?.totalSleepSeconds ?? null)}
            />
            <Tile
              label="Readiness"
              value={latest?.readinessScore != null ? String(latest.readinessScore) : "–"}
              sub={latest?.day}
            />
            <Tile
              label="7-day avg HRV"
              value={hrv7 != null ? `${Math.round(hrv7)} ms` : "–"}
              sub={
                hrvDelta != null
                  ? `${hrvDelta >= 0 ? "+" : ""}${hrvDelta} vs prior week`
                  : null
              }
            />
            <Tile
              label="7-day resting HR"
              value={rhr7 != null ? `${Math.round(rhr7)} bpm` : "–"}
            />
            <Tile
              label="This week"
              value={`${Math.round(weekKm * 10) / 10} km`}
              sub={weekPlannedKm ? `of ${weekPlannedKm} km planned` : "no plan set"}
            />
          </div>

          <Card title="This week's plan">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {weekPlan.length === 0 && (
                <p className="col-span-full text-sm text-zinc-500">
                  No plan for this week — ask your coach to build one.
                </p>
              )}
              {weekPlan.map((p) => (
                <div
                  key={p.day}
                  className={`rounded-lg border p-2 text-xs ${statusColor[p.status] ?? statusColor.planned}`}
                >
                  <p className="font-medium">
                    {new Date(`${p.day}T12:00:00`).toLocaleDateString("en-US", {
                      weekday: "short",
                    })}{" "}
                    · {p.workoutType}
                    {p.plannedDistanceKm ? ` ${p.plannedDistanceKm}k` : ""}
                  </p>
                  <p className="mt-1 line-clamp-2 opacity-80">{p.description}</p>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Sleep stages (30 days)">
              <SleepChart data={sleepData} />
            </Card>
            <Card title="Sleep & readiness scores (30 days)">
              <ScoresChart data={scoreData} />
            </Card>
            <Card title="Recovery (30 days)">
              <RecoveryCharts data={recoveryData} />
            </Card>
            <Card title="Weekly training load (12 weeks)">
              <TrainingLoadChart data={load} />
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Nutrition (14 days)">
              {nutrition.length ? (
                <NutritionChart data={nutrition} />
              ) : (
                <p className="text-sm text-zinc-500">
                  No meals logged yet — tell your coach what you ate.
                </p>
              )}
            </Card>
            <Card title="Recent runs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="text-xs text-zinc-500">
                      <th className="pb-2 font-normal">Date</th>
                      <th className="pb-2 font-normal">Name</th>
                      <th className="pb-2 text-right font-normal">Dist</th>
                      <th className="pb-2 text-right font-normal">Pace</th>
                      <th className="pb-2 text-right font-normal">HR</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {recentRuns.map((r) => (
                      <tr key={r.id} className="border-t border-zinc-800/70">
                        <td className="py-1.5 text-zinc-400">{r.day}</td>
                        <td className="max-w-40 truncate py-1.5">{r.name}</td>
                        <td className="py-1.5 text-right">
                          {r.distanceKm != null ? `${r.distanceKm.toFixed(1)} km` : "–"}
                        </td>
                        <td className="py-1.5 text-right">{formatPace(r.paceSecPerKm)}</td>
                        <td className="py-1.5 text-right">
                          {r.avgHr != null ? Math.round(r.avgHr) : "–"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
