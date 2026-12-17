import { z } from "zod";
import type { Analysis, Beat, MarkerKind, Segment } from "./types";
import { snippet } from "./heuristic";

const clamp = (lo: number, hi: number) => z.coerce.number().transform((v) => Math.max(lo, Math.min(hi, v)));
const beatRef = z.union([z.coerce.number().int(), z.null()]).optional().transform((v) => (v === undefined ? null : v));

export const AiOutputSchema = z.object({
  beats: z.array(z.object({
    id: z.coerce.number().int(),
    type: z.enum(["what_is", "what_could_be"]),
    intensity: clamp(0, 1),
    label: z.string().default(""),
    reason: z.string().default(""),
  })).min(1),
  markers: z.object({ callToAdventure: beatRef, starMoment: beatRef, callToAction: beatRef }),
  bigIdea: z.object({ found: z.boolean(), statement: z.string().default(""), beatId: beatRef, draft: z.string().default(""), tip: z.string().default("") }),
  sparkline: z.object({ score: clamp(0, 100).transform((v) => Math.round(v)), verdict: z.string(), notes: z.array(z.string()).default([]) }),
  star: z.object({ found: z.boolean(), beatId: beatRef, why: z.string(), ideas: z.array(z.object({ kind: z.string(), idea: z.string() })).min(1).max(5) }),
  revisions: z.array(z.object({
    priority: z.enum(["high", "medium", "low"]).catch("medium"),
    title: z.string(),
    detail: z.string(),
    beatId: beatRef,
    rewrite: z.string().optional(),
    source: z.string().default("Resonate"),
  })).max(12),
  summary: z.string().default(""),
});

export type AiOutput = z.infer<typeof AiOutputSchema>;

/** Pull a JSON object out of a model reply (handles code fences and leading prose). */
export function extractJson(raw: string): unknown {
  const fence = raw.match(/[\x60]{3}(?:json)?\s*([\s\S]*?)[\x60]{3}/i);
  const body = fence ? fence[1] : raw;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("The AI reply did not contain JSON.");
  return JSON.parse(body.slice(start, end + 1));
}

export function parseAiOutput(raw: unknown): { ok: true; data: AiOutput } | { ok: false; error: string } {
  let value = raw;
  try {
    if (typeof raw === "string") value = extractJson(raw);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  const r = AiOutputSchema.safeParse(value);
  if (r.success) return { ok: true, data: r.data };
  return { ok: false, error: r.error.issues.slice(0, 3).map((i) => i.path.join(".") + ": " + i.message).join("; ") };
}

/** Combine the AI's reading with our numbered segments; anything missing falls back to the local analysis. */
export function mergeAi(segments: Segment[], ai: AiOutput, local: Analysis, meta: { provider: string; model: string }): Analysis {
  const ids = new Set(segments.map((s) => s.id));
  const valid = (id: number | null) => (id !== null && ids.has(id) ? id : null);
  const byId = new Map(ai.beats.map((b) => [b.id, b]));
  const beats: Beat[] = segments.map((s) => {
    const a = byId.get(s.id);
    const l = local.beats.find((b) => b.id === s.id)!;
    if (!a) return { ...l, markers: [] };
    const mag = Math.max(0.12, a.intensity);
    const value = a.type === "what_could_be" ? mag : -mag;
    return { ...s, type: a.type, value: Math.round(value * 100) / 100, label: a.label || snippet(s.text, 7), reason: a.reason || l.reason, markers: [] };
  });
  const mark = (id: number | null, kind: MarkerKind) => {
    const b = beats.find((x) => x.id === id);
    if (b) b.markers.push(kind);
  };
  mark(valid(ai.markers.callToAdventure), "call_to_adventure");
  const starId = valid(ai.markers.starMoment) ?? valid(ai.star.beatId);
  if (ai.star.found) mark(starId, "star_moment");
  mark(valid(ai.markers.callToAction) ?? beats[beats.length - 1].id, "call_to_action");

  let transitions = 0;
  for (let i = 1; i < beats.length; i++) if (beats[i].type !== beats[i - 1].type) transitions++;
  const isShare = beats.filter((b) => b.type === "what_is").length / beats.length;
  const starBeat = beats.find((b) => b.id === starId);

  return {
    engine: "ai",
    provider: meta.provider,
    model: meta.model,
    beats,
    bigIdea: { found: ai.bigIdea.found, statement: ai.bigIdea.statement, beatId: valid(ai.bigIdea.beatId), draft: ai.bigIdea.draft || local.bigIdea.draft, tip: ai.bigIdea.tip || local.bigIdea.tip },
    sparkline: { score: ai.sparkline.score, verdict: ai.sparkline.verdict, transitions, whatIsShare: Math.round(isShare * 100) / 100, notes: ai.sparkline.notes.length ? ai.sparkline.notes : local.sparkline.notes },
    star: { found: ai.star.found && !!starBeat, beatId: ai.star.found && starBeat ? starBeat.id : null, quote: starBeat ? snippet(starBeat.text, 40) : "", why: ai.star.why, ideas: ai.star.ideas },
    revisions: ai.revisions.map((r) => ({ ...r, beatId: valid(r.beatId) })),
    summary: ai.summary || local.summary,
  };
}
