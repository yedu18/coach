import { NextResponse } from "next/server";
import { syncAll } from "@/lib/sync";

export async function POST() {
  const results = await syncAll();
  const failed = results.some((r) => r.status === "error");
  return NextResponse.json({ results }, { status: failed ? 502 : 200 });
}
