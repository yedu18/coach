import { and, eq } from "drizzle-orm";
import { runAgentTurn } from "@/lib/agent/loop";
import { nowISO, todayISO } from "@/lib/dates";
import { db, schema } from "@/lib/db";
import { syncAll } from "@/lib/sync";

export type BriefingType = "morning" | "weekly";

const PROMPTS: Record<BriefingType, string> = {
  morning:
    "Produce today's morning briefing. Pull last night's sleep and readiness plus today's planned workout, then write: (1) how I slept and what my readiness means today, (2) today's workout with any readiness-based adjustment (state the original if you adjust), (3) one nutrition nudge tied to today's training. If data looks stale, sync first. Markdown, under 250 words, no preamble — start with a heading like '## Morning Briefing — <date>'.",
  weekly:
    "Produce my weekly review. Pull the last 7 days of runs, training plan, sleep/HRV trends, and nutrition log, then write: (1) training — what was planned vs what I actually did, called out plainly, (2) recovery trends over the week, (3) nutrition adherence, (4) next week's plan — write it with upsert_training_plan first (respect the hard/easy principle and any active goal), then summarize it in a table. Markdown, under 400 words, start with '## Weekly Review — <date>'.",
};

export function getBriefing(type: BriefingType, forDate: string) {
  return db
    .select()
    .from(schema.briefings)
    .where(and(eq(schema.briefings.type, type), eq(schema.briefings.forDate, forDate)))
    .get();
}

/**
 * Generate and store a briefing. Skips (returns the existing one) when a
 * briefing of this type already exists for the date, unless force is set.
 */
export async function generateBriefing(
  type: BriefingType,
  opts: { force?: boolean } = {},
) {
  const forDate = todayISO();
  const existing = getBriefing(type, forDate);
  if (existing && !opts.force) return { briefing: existing, created: false };

  await syncAll();
  const result = await runAgentTurn([
    { role: "user", content: [{ type: "text", text: PROMPTS[type] }] },
  ]);
  if (!result.finalText.trim()) {
    throw new Error("Briefing generation produced no text");
  }

  const briefing = db
    .insert(schema.briefings)
    .values({
      type,
      forDate,
      contentMd: result.finalText,
      createdAt: nowISO(),
    })
    .returning()
    .get();
  return { briefing, created: true };
}
