import { desc } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import BriefingCard from "@/components/briefings/BriefingCard";
import GenerateBriefingButton from "@/components/briefings/GenerateBriefingButton";

export const metadata = { title: "Briefings · Coach" };
export const dynamic = "force-dynamic";

export default function BriefingsPage() {
  const briefings = db
    .select()
    .from(schema.briefings)
    .orderBy(desc(schema.briefings.createdAt))
    .limit(30)
    .all();

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Briefings</h1>
        <GenerateBriefingButton />
      </div>
      {briefings.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500">
          No briefings yet. The morning briefing generates daily at 6:30, or
          generate one now.
        </p>
      ) : (
        briefings.map((b) => <BriefingCard key={b.id} briefing={b} />)
      )}
    </div>
  );
}
