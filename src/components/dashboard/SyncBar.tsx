"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface SyncInfo {
  source: string;
  lastRunAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
}

function ago(iso: string | null): string {
  if (!iso) return "never";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export default function SyncBar({
  syncState,
  stravaConnected,
  mockMode,
}: {
  syncState: SyncInfo[];
  stravaConnected: boolean;
  mockMode: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function syncNow() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const data = await res.json();
      const failed = (data.results ?? []).filter(
        (r: { status: string }) => r.status === "error",
      );
      if (failed.length) {
        setError(failed.map((f: { source: string; error: string }) => `${f.source}: ${f.error}`).join("; "));
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500">
      {mockMode && (
        <span className="rounded-full bg-amber-900/40 px-2 py-0.5 text-amber-300">
          mock data
        </span>
      )}
      {syncState.map((s) => (
        <span key={s.source}>
          {s.source} synced {ago(s.lastRunAt)}
          {s.lastStatus === "error" && <span className="text-red-400"> (failed)</span>}
        </span>
      ))}
      {!stravaConnected && !mockMode && (
        <a
          href="/api/strava/connect"
          className="rounded-lg border border-orange-800 px-2.5 py-1 text-orange-300 hover:bg-orange-950"
        >
          Connect Strava
        </a>
      )}
      <button
        onClick={syncNow}
        disabled={busy}
        className="rounded-lg border border-zinc-700 px-2.5 py-1 text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
      >
        {busy ? "Syncing…" : "Sync now"}
      </button>
      {error && <span className="text-red-400">{error}</span>}
    </div>
  );
}
