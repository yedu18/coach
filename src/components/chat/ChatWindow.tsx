"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";

interface DisplayMessage {
  id: number | string;
  role: string;
  text: string;
  tools: string[];
}

interface Conversation {
  id: number;
  title: string | null;
  updatedAt: string;
}

const TOOL_LABELS: Record<string, string> = {
  get_health_metrics: "Checking your sleep & recovery data",
  get_activities: "Looking at your runs",
  log_food: "Logging food",
  get_nutrition_log: "Reviewing your food log",
  set_goal: "Saving goal",
  update_goal: "Updating goal",
  get_goals: "Checking your goals",
  get_profile: "Reading your profile",
  update_profile: "Updating your profile",
  upsert_training_plan: "Writing your training plan",
  get_training_plan: "Checking your training plan",
  search_history: "Searching past conversations",
  trigger_sync: "Syncing fresh data",
};

function ToolChip({ name }: { name: string }) {
  return (
    <span className="mr-1 mb-1 inline-block rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-xs text-zinc-400">
      {TOOL_LABELS[name] ?? name}
    </span>
  );
}

function Bubble({ m }: { m: DisplayMessage }) {
  if (m.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-emerald-900/60 px-4 py-2.5 text-sm whitespace-pre-wrap">
          {m.text}
        </div>
      </div>
    );
  }
  return (
    <div className="flex justify-start">
      <div className="max-w-[85%]">
        {m.tools.length > 0 && (
          <div className="mb-1">
            {m.tools.map((t, i) => (
              <ToolChip key={`${t}-${i}`} name={t} />
            ))}
          </div>
        )}
        {m.text && (
          <div className="prose prose-invert prose-sm max-w-none rounded-2xl rounded-bl-sm bg-zinc-900 px-4 py-2.5 [&_table]:text-xs">
            <ReactMarkdown>{m.text}</ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ChatWindow() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadConversations = useCallback(async () => {
    const res = await fetch("/api/chat");
    const data = await res.json();
    setConversations(data.conversations ?? []);
  }, []);

  const loadMessages = useCallback(async (id: number) => {
    const res = await fetch(`/api/chat?conversationId=${id}`);
    const data = await res.json();
    setMessages(data.messages ?? []);
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const selectConversation = (id: number) => {
    setConversationId(id);
    setError(null);
    loadMessages(id);
  };

  const newChat = () => {
    setConversationId(null);
    setMessages([]);
    setError(null);
  };

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setBusy(true);
    setError(null);
    setMessages((m) => [
      ...m,
      { id: `u-${Date.now()}`, role: "user", text, tools: [] },
      { id: "streaming", role: "assistant", text: "", tools: [] },
    ]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, message: text }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Request failed (${res.status})`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let newConvId: number | null = null;

      const patchStreaming = (fn: (m: DisplayMessage) => DisplayMessage) =>
        setMessages((msgs) =>
          msgs.map((m) => (m.id === "streaming" ? fn(m) : m)),
        );

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const raw of events) {
          const line = raw.trim();
          if (!line.startsWith("data: ")) continue;
          const event = JSON.parse(line.slice(6));
          if (event.type === "meta") newConvId = event.conversationId;
          else if (event.type === "text")
            patchStreaming((m) => ({ ...m, text: m.text + event.delta }));
          else if (event.type === "tool")
            patchStreaming((m) => ({ ...m, tools: [...m.tools, event.name] }));
          else if (event.type === "error") throw new Error(event.message);
        }
      }
      if (newConvId && conversationId === null) {
        setConversationId(newConvId);
        loadConversations();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setMessages((msgs) =>
        msgs
          .map((m) => (m.id === "streaming" ? { ...m, id: `a-${Date.now()}` } : m))
          .filter((m) => m.role !== "assistant" || m.text || m.tools.length),
      );
      setBusy(false);
    }
  }

  return (
    <div className="flex h-[calc(100vh-7.5rem)] gap-4">
      <aside className="hidden w-56 shrink-0 flex-col gap-1 overflow-y-auto md:flex">
        <button
          onClick={newChat}
          className="mb-2 rounded-lg border border-zinc-700 px-3 py-2 text-left text-sm text-zinc-200 hover:bg-zinc-800"
        >
          + New chat
        </button>
        {conversations.map((c) => (
          <button
            key={c.id}
            onClick={() => selectConversation(c.id)}
            className={`truncate rounded-lg px-3 py-2 text-left text-sm ${
              c.id === conversationId
                ? "bg-zinc-800 text-zinc-100"
                : "text-zinc-400 hover:bg-zinc-900"
            }`}
          >
            {c.title || `Chat ${c.id}`}
          </button>
        ))}
      </aside>

      <section className="flex min-w-0 flex-1 flex-col rounded-xl border border-zinc-800 bg-zinc-950">
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 && (
            <div className="mt-16 text-center text-sm text-zinc-500">
              <p className="mb-2 text-base text-zinc-300">
                Your coach is ready.
              </p>
              <p>Try: &ldquo;How did I sleep this week?&rdquo; · &ldquo;I had a chicken burrito for lunch&rdquo; · &ldquo;Help me set a running goal&rdquo;</p>
            </div>
          )}
          {messages.map((m) => (
            <Bubble key={m.id} m={m} />
          ))}
          {busy && (
            <div className="text-xs text-zinc-500">Coach is thinking…</div>
          )}
          {error && (
            <div className="rounded-lg border border-red-900 bg-red-950/50 px-3 py-2 text-sm text-red-300">
              {error}
            </div>
          )}
          <div ref={bottomRef} />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex gap-2 border-t border-zinc-800 p-3"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message your coach…"
            className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm outline-none placeholder:text-zinc-600 focus:border-emerald-600"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
          >
            Send
          </button>
        </form>
      </section>
    </div>
  );
}
