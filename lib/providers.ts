import { AI_JSON_SCHEMA, SYSTEM_PROMPT, buildUserPrompt } from "./prompt";
import type { Segment } from "./types";

export type Provider = "anthropic" | "openai" | "xai";
export const PROVIDERS: Provider[] = ["anthropic", "openai", "xai"];

export function defaultModel(p: Provider): string {
  if (p === "anthropic") return process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5";
  if (p === "openai") return process.env.OPENAI_MODEL || "gpt-4o-mini";
  return process.env.XAI_MODEL || "grok-3-mini";
}

export function serverKey(p: Provider): string | undefined {
  const k = p === "anthropic" ? process.env.ANTHROPIC_API_KEY : p === "openai" ? process.env.OPENAI_API_KEY : process.env.XAI_API_KEY;
  return k && k.trim() ? k.trim() : undefined;
}

/** The provider the server will use with its own key, or null if none is configured. */
export function serverProvider(): Provider | null {
  const preferred = (process.env.AI_PROVIDER || "").toLowerCase() as Provider;
  if (PROVIDERS.includes(preferred) && serverKey(preferred)) return preferred;
  return PROVIDERS.find((p) => serverKey(p)) ?? null;
}

export class ProviderError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}

async function readError(res: Response): Promise<string> {
  try {
    const j = await res.json();
    return (j && j.error && (j.error.message || j.error)) || res.statusText;
  } catch { return res.statusText; }
}

export async function callModel(p: Provider, apiKey: string, segments: Segment[]): Promise<{ raw: unknown; model: string }> {
  const model = defaultModel(p);
  const user = buildUserPrompt(segments);
  const signal = AbortSignal.timeout(55000);
  if (p === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal,
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model, max_tokens: 8000, system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: user }],
        tools: [{ name: "report_analysis", description: "Report the Sparkline analysis and coaching.", input_schema: AI_JSON_SCHEMA }],
        tool_choice: { type: "tool", name: "report_analysis" },
      }),
    });
    if (!res.ok) throw new ProviderError("Anthropic: " + (await readError(res)), res.status === 401 ? 401 : 502);
    const j = await res.json();
    const tool = (j.content || []).find((c: { type: string }) => c.type === "tool_use");
    if (!tool) throw new ProviderError("Anthropic returned no structured result.");
    return { raw: tool.input, model };
  }
  const url = p === "openai" ? "https://api.openai.com/v1/chat/completions" : "https://api.x.ai/v1/chat/completions";
  const res = await fetch(url, {
    method: "POST", signal,
    headers: { "content-type": "application/json", authorization: "Bearer " + apiKey },
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT + "\n\nJSON schema to follow exactly:\n" + JSON.stringify(AI_JSON_SCHEMA) },
        { role: "user", content: user },
      ],
    }),
  });
  const name = p === "openai" ? "OpenAI" : "xAI";
  if (!res.ok) throw new ProviderError(name + ": " + (await readError(res)), res.status === 401 ? 401 : 502);
  const j = await res.json();
  const content = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  if (!content) throw new ProviderError(name + " returned an empty reply.");
  return { raw: String(content), model };
}
