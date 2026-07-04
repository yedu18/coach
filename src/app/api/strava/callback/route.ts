import { NextRequest, NextResponse } from "next/server";
import { exchangeAuthorizationCode } from "@/lib/integrations/strava";
import { syncStrava } from "@/lib/sync";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const error = req.nextUrl.searchParams.get("error");
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  if (error || !code) {
    return NextResponse.redirect(`${appUrl}/?strava=denied`);
  }
  try {
    await exchangeAuthorizationCode(code);
    await syncStrava();
    return NextResponse.redirect(`${appUrl}/?strava=connected`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.redirect(
      `${appUrl}/?strava=error&message=${encodeURIComponent(message)}`,
    );
  }
}
