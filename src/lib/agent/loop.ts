import Anthropic from "@anthropic-ai/sdk";
import { anthropicTools, execTool } from "./tools";
import { systemBlocks } from "./system-prompt";

const MAX_ITERATIONS = 15;

const globalForClient = globalThis as unknown as { __coachAnthropic?: Anthropic };
function client(): Anthropic {
  globalForClient.__coachAnthropic ??= new Anthropic();
  return globalForClient.__coachAnthropic;
}

export function coachModel(): string {
  return process.env.COACH_MODEL ?? "claude-sonnet-5";
}

export interface AgentTurnEvents {
  onTextDelta?: (delta: string) => void;
  onToolUse?: (name: string) => void;
}

export interface AgentTurnResult {
  /** The full message array including all new assistant/tool-result turns. */
  messages: Anthropic.MessageParam[];
  /** Messages appended during this turn (for persistence). */
  appended: Anthropic.MessageParam[];
  finalText: string;
  refused: boolean;
}

/**
 * Run one agent turn: stream the assistant response, execute any tool calls,
 * and repeat until the model stops asking for tools.
 *
 * `messages` must end with the new user message. The array is not mutated;
 * a new array is returned.
 */
export async function runAgentTurn(
  inputMessages: Anthropic.MessageParam[],
  events: AgentTurnEvents = {},
): Promise<AgentTurnResult> {
  const messages = [...inputMessages];
  const appended: Anthropic.MessageParam[] = [];
  let finalText = "";

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const stream = client().messages.stream({
      model: coachModel(),
      max_tokens: 8192,
      system: systemBlocks(),
      tools: anthropicTools,
      messages,
    });
    if (events.onTextDelta) stream.on("text", events.onTextDelta);
    const msg = await stream.finalMessage();

    const assistantTurn: Anthropic.MessageParam = {
      role: "assistant",
      content: msg.content,
    };
    messages.push(assistantTurn);
    appended.push(assistantTurn);
    finalText = msg.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");

    if (msg.stop_reason === "refusal") {
      return { messages, appended, finalText, refused: true };
    }
    if (msg.stop_reason !== "tool_use") {
      return { messages, appended, finalText, refused: false };
    }

    const toolUses = msg.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
    );
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const use of toolUses) {
      events.onToolUse?.(use.name);
      const { content, isError } = await execTool(use.name, use.input);
      results.push({
        type: "tool_result",
        tool_use_id: use.id,
        content,
        ...(isError ? { is_error: true } : {}),
      });
    }
    // All tool results go back in ONE user message.
    const resultTurn: Anthropic.MessageParam = { role: "user", content: results };
    messages.push(resultTurn);
    appended.push(resultTurn);
  }

  return { messages, appended, finalText, refused: false };
}
