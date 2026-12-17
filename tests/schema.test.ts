import { describe, expect, it } from "vitest";
import { AiOutputSchema, extractJson, mergeAi, parseAiOutput } from "../lib/schema";
import { analyzeLocal } from "../lib/heuristic";
import { segmentScript } from "../lib/segment";
import { SAMPLES } from "../lib/samples";

const text = SAMPLES[0].text;
const segs = segmentScript(text);

function validOutput() {
  return {
    beats: segs.map((s, i) => ({ id: s.id, type: i % 2 ? "what_could_be" : "what_is", intensity: 0.7, label: "Beat " + s.id, reason: "Because." })),
    markers: { callToAdventure: 2, starMoment: 4, callToAction: segs.length },
    bigIdea: { found: true, statement: "Leftover food should feed students.", beatId: 3, draft: "Draft.", tip: "Tip." },
    sparkline: { score: 82, verdict: "Strong", notes: ["Moves well."] },
    star: { found: true, beatId: 4, why: "The bag.", ideas: [{ kind: "Prop", idea: "Hold the bag." }, { kind: "Stat", idea: "600 pounds." }] },
    revisions: [{ priority: "high", title: "Fix", detail: "Do it.", beatId: 1, rewrite: "New line.", source: "Resonate" }],
    summary: "Nice.",
  };
}

describe("AI output schema", () => {
  it("accepts a valid object", () => {
    expect(AiOutputSchema.safeParse(validOutput()).success).toBe(true);
  });
  it("rejects missing required fields and bad enums", () => {
    const bad = validOutput() as Record<string, unknown>;
    delete bad.star;
    expect(parseAiOutput(bad).ok).toBe(false);
    const bad2 = validOutput();
    (bad2.beats[0] as { type: string }).type = "maybe";
    expect(parseAiOutput(bad2).ok).toBe(false);
  });
  it("clamps out-of-range numbers and tolerates odd priorities", () => {
    const o = validOutput();
    o.beats[0].intensity = 3;
    o.sparkline.score = 140;
    (o.revisions[0] as { priority: string }).priority = "urgent";
    const r = parseAiOutput(o);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.beats[0].intensity).toBe(1);
      expect(r.data.sparkline.score).toBe(100);
      expect(r.data.revisions[0].priority).toBe("medium");
    }
  });
  it("extracts JSON from a fenced model reply", () => {
    const fence = "\x60\x60\x60";
    const raw = "Sure! Here it is:\n" + fence + "json\n" + JSON.stringify(validOutput()) + "\n" + fence;
    expect(parseAiOutput(raw).ok).toBe(true);
    expect(() => extractJson("no json here")).toThrow();
  });
  it("merges AI output onto segments and ignores unknown beat ids", () => {
    const o = validOutput();
    o.markers.starMoment = 999;
    o.star.beatId = 4;
    o.revisions[0].beatId = 999;
    const r = parseAiOutput(o);
    if (!r.ok) throw new Error(r.error);
    const a = mergeAi(segs, r.data, analyzeLocal(text, segs), { provider: "anthropic", model: "test" });
    expect(a.engine).toBe("ai");
    expect(a.beats.length).toBe(segs.length);
    expect(a.beats.find((b) => b.id === 4)!.markers).toContain("star_moment");
    expect(a.revisions[0].beatId).toBeNull();
    expect(a.beats[1].value).toBeGreaterThan(0);
    expect(a.beats[0].value).toBeLessThan(0);
  });
});
