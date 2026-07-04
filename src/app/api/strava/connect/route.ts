import { NextResponse } from "next/server";
import { stravaAuthorizeUrl } from "@/lib/integrations/strava";

export async function GET() {
  try {
    return NextResponse.redirect(stravaAuthorizeUrl());
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
