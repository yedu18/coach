import type Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { runAgentTurn } from "@/lib/agent/loop";
import { nowISO } from "@/lib/dates";
import { db, schema } from "@/lib/db";

export const dynamic = "force-dynamic";

interface ChatBody {
  conversationId?: number;
  message: string;
}

/** Rows -> display messages (text + tool chips, tool_result rows skipped). */
function toDisplay(rows: (typeof schema.messages.$inferSelect)[]) {
  const display: Array<{ id: number; role: string; text: string; tools: string[] }> = [];
  for (const row of rows) {
    const content = JSON.parse(row.contentJson) as
      | string
      | Anthropic.ContentBlockParam[];
    if (typeof content === "string") {
      display.push({ id: row.id, role: row.role, text: content, tools: [] });
      continue;
    }
    const isToolResult = content.some((b) => b.type === "tool_result");
    if (isToolResult) continue;
    const text = content
      .filter((b): b is Anthropic.TextBlockParam => b.type === "text")
      .map((b) => b.text)
      .join("");
    const tools = content
      .filter((b): b is Anthropic.ToolUseBlockParam => b.type === "tool_use")
      .map((b) => b.name);
    if (text || tools.length) {
      display.push({ id: row.id, role: row.role, text, tools });
    }
  }
  return display;
}

export async function GET(req: NextRequest) {
  const idParam = req.nextUrl.searchParams.get("conversationId");
  if (!idParam) {
    const conversations = db
      .select()
      .from(schema.conversations)
      .orderBy(asc(schema.conversations.createdAt))
      .all()
      .reverse();
    return NextResponse.json({ conversations });
  }
  const rows = db
    .select()
    .from(schema.messages)
    .where(eq(schema.messages.conversationId, Number(idParam)))
    .orderBy(asc(schema.messages.id))
    .all();
  return NextResponse.json({ messages: toDisplay(rows) });
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as ChatBody;
  if (!body.message?.trim()) {
    return NextResponse.json({ error: "message is required" }, { status: 400 });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY is not set — add it to .env.local" },
      { status: 500 },
    );
  }

  const now = nowISO();
  let conversationId = body.conversationId;
  if (!conversationId) {
    const conv = db
      .insert(schema.conversations)
      .values({
        title: body.message.slice(0, 60),
        createdAt: now,
        updatedAt: now,
      })
      .returning()
      .get();
    conversationId = conv.id;
  } else {
    db.update(schema.conversations)
      .set({ updatedAt: now })
      .where(eq(schema.conversations.id, conversationId))
      .run();
  }

  // Rebuild the Anthropic message array from persisted rows.
  const history: Anthropic.MessageParam[] = db
    .select()
    .from(schema.messages)
    .where(eq(schema.messages.conversationId, conversationId))
    .orderBy(asc(schema.messages.id))
    .all()
    .map((row) => ({
      role: row.role as "user" | "assistant",
      content: JSON.parse(row.contentJson),
    }));

  const userTurn: Anthropic.MessageParam = {
    role: "user",
    content: [{ type: "text", text: body.message }],
  };
  db.insert(schema.messages)
    .values({
      conversationId,
      role: "user",
      contentJson: JSON.stringify(userTurn.content),
      createdAt: now,
    })
    .run();

  const convId = conversationId;
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: Record<string, unknown>) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      send({ type: "meta", conversationId: convId });
      try {
        const result = await runAgentTurn([...history, userTurn], {
          onTextDelta: (delta) => send({ type: "text", delta }),
          onToolUse: (name) => send({ type: "tool", name }),
        });
        for (const turn of result.appended) {
          db.insert(schema.messages)
            .values({
              conversationId: convId,
              role: turn.role,
              contentJson: JSON.stringify(turn.content),
              createdAt: nowISO(),
            })
            .run();
        }
        if (result.refused) {
          send({
            type: "text",
            delta: "\n\n_I can't help with that one — let's get back to training._",
          });
        }
        send({ type: "done" });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        send({ type: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
