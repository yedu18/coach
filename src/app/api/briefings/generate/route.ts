import { NextRequest, NextResponse } from "next/server";
import { generateBriefing, type BriefingType } from "@/lib/briefings/generate";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const type = (req.nextUrl.searchParams.get("type") ?? "morning") as BriefingType;
  if (type !== "morning" && type !== "weekly") {
    return NextResponse.json({ error: "type must be morning|weekly" }, { status: 400 });
  }
  const force = req.nextUrl.searchParams.get("force") === "1";
  try {
    const result = await generateBriefing(type, { force });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
