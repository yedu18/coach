/**
 * Node-only startup: briefing cron registration. Loaded from
 * instrumentation.ts strictly under the nodejs runtime.
 * Guarded so dev hot-reloads don't double-register.
 */
import cron from "node-cron";
import { generateBriefing } from "@/lib/briefings/generate";

export function registerCron() {
  const g = globalThis as unknown as { __coachCron?: boolean };
  if (g.__coachCron) return;
  g.__coachCron = true;

  const morningExpr = process.env.BRIEFING_MORNING_CRON ?? "30 6 * * *";
  const weeklyExpr = process.env.BRIEFING_WEEKLY_CRON ?? "0 18 * * 0";

  const run = async (type: "morning" | "weekly") => {
    try {
      const { created } = await generateBriefing(type);
      if (created) console.log(`[coach] generated ${type} briefing`);
    } catch (err) {
      console.error(`[coach] ${type} briefing failed:`, err);
    }
  };

  cron.schedule(morningExpr, () => void run("morning"));
  cron.schedule(weeklyExpr, () => void run("weekly"));
  console.log(
    `[coach] briefing cron registered (morning: ${morningExpr}, weekly: ${weeklyExpr})`,
  );

  // Catch-up: if the machine was asleep at briefing time, generate on boot.
  // generateBriefing() is a no-op when today's briefing already exists.
  if (process.env.ANTHROPIC_API_KEY) {
    const now = new Date();
    const [min, hour] = morningExpr.split(" ");
    const due = new Date(now);
    due.setHours(Number(hour) || 6, Number(min) || 30, 0, 0);
    if (now >= due) void run("morning");
  }
}
