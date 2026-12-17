import { NextResponse } from "next/server";
import { analyzeLocal } from "../../../lib/heuristic";
import { callModel, PROVIDERS, ProviderError, serverKey, serverProvider, type Provider } from "../../../lib/providers";
import { mergeAi, parseAiOutput } from "../../../lib/schema";
import { segmentScript } from "../../../lib/segment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_CHARS = 60000;

function err(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(req: Request) {
  let body: { script?: unknown; passcode?: unknown; apiKey?: unknown; provider?: unknown; engine?: unknown };
  try { body = await req.json(); } catch { return err("Send JSON with a 'script' field.", 400); }
  const script = typeof body.script === "string" ? body.script : "";
  if (script.trim().length < 80) return err("Please paste a longer script (at least a few sentences).", 400);
  if (script.length > MAX_CHARS) return err("That script is too long (limit is about 60,000 characters). Try one talk at a time.", 413);

  const segments = segmentScript(script);
  const local = analyzeLocal(script, segments);
  if (body.engine === "local") return NextResponse.json({ analysis: local });

  // Who pays for the AI call?
  const userKey = typeof body.apiKey === "string" && body.apiKey.trim() ? body.apiKey.trim() : "";
  let provider: Provider | null;
  let key: string | undefined;
  if (userKey) {
    provider = PROVIDERS.includes(body.provider as Provider) ? (body.provider as Provider) : "anthropic";
    key = userKey;
  } else {
    provider = serverProvider();
    key = provider ? serverKey(provider) : undefined;
    if (!provider || !key) return err("AI coaching isn't set up on this site yet. Use Quick Local Analysis, or paste your own API key.", 400);
    const pass = (process.env.CLASS_PASSCODE || "").trim();
    if (pass && (typeof body.passcode !== "string" || body.passcode.trim() !== pass)) return err("That class passcode isn't right. Ask your instructor for it.", 401);
  }

  try {
    const { raw, model } = await callModel(provider, key, segments);
    const parsed = parseAiOutput(raw);
    if (!parsed.ok) return err("The AI reply didn't match the expected format (" + parsed.error + "). Try again.", 502);
    return NextResponse.json({ analysis: mergeAi(segments, parsed.data, local, { provider, model }) });
  } catch (e) {
    if (e instanceof ProviderError) return err(e.message, e.status === 401 ? 401 : 502);
    if (e instanceof Error && e.name === "TimeoutError") return err("The AI took too long to answer. Try again, or use Quick Local Analysis.", 504);
    return err("The AI request failed. Try again, or use Quick Local Analysis.", 502);
  }
}
