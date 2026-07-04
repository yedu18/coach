"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function GenerateBriefingButton() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function generate(type: "morning" | "weekly") {
    setBusy(type);
    setError(null);
    try {
      const res = await fetch(`/api/briefings/generate?type=${type}&force=1`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Failed (${res.status})`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {error && <span className="max-w-xs truncate text-xs text-red-400">{error}</span>}
      {(["morning", "weekly"] as const).map((type) => (
        <button
          key={type}
          onClick={() => generate(type)}
          disabled={busy !== null}
          className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
        >
          {busy === type ? "Generating…" : type === "morning" ? "Generate morning" : "Generate weekly"}
        </button>
      ))}
    </div>
  );
}
