import { describe, expect, it } from "vitest";
import { analyzeLocal } from "../lib/heuristic";
import { segmentScript, splitSentences } from "../lib/segment";
import { SAMPLES } from "../lib/samples";

const sample = (id: string) => SAMPLES.find((s) => s.id === id)!.text;

describe("segmentScript", () => {
  it("keeps paragraph boundaries and exact offsets", () => {
    const text = sample("pitch");
    const segs = segmentScript(text);
    expect(segs.length).toBeGreaterThanOrEqual(6);
    for (const s of segs) expect(text.slice(s.start, s.end)).toBe(s.text);
    expect(segs.map((s) => s.id)).toEqual(segs.map((_, i) => i + 1));
  });
  it("splits an unpunctuated caption blob into several beats", () => {
    const blob = Array.from({ length: 400 }, (_, i) => "word" + (i % 17)).join(" ");
    const segs = segmentScript(blob);
    expect(segs.length).toBeGreaterThan(5);
    expect(segs.length).toBeLessThanOrEqual(36);
  });
  it("does not split decimals or money into separate sentences", () => {
    const s = splitSentences("We raised $1.5 million. It took 2.5 years.");
    expect(s.length).toBe(2);
  });
  it("returns nothing for blank input", () => {
    expect(segmentScript("   \n\n  ")).toEqual([]);
  });
});

describe("analyzeLocal", () => {
  it("finds a moving Sparkline, a S.T.A.R. moment and a call to action in the pitch", () => {
    const a = analyzeLocal(sample("pitch"));
    expect(a.engine).toBe("local");
    expect(a.sparkline.transitions).toBeGreaterThanOrEqual(3);
    expect(a.sparkline.score).toBeGreaterThanOrEqual(55);
    expect(a.star.found).toBe(true);
    const marks = a.beats.flatMap((b) => b.markers);
    expect(marks).toContain("star_moment");
    expect(marks).toContain("call_to_action");
    expect(marks).toContain("call_to_adventure");
    expect(a.beats[0].type).toBe("what_is");
    expect(a.beats[a.beats.length - 1].markers).toContain("call_to_action");
  });
  it("scores a slide-reading status update as flat and flags the teleprompter habit", () => {
    const a = analyzeLocal(sample("flat"));
    const good = analyzeLocal(sample("library"));
    expect(a.sparkline.score).toBeLessThan(50);
    expect(good.sparkline.score).toBeGreaterThan(a.sparkline.score);
    expect(a.revisions.some((r) => /narrating the slides/i.test(r.title))).toBe(true);
    expect(a.revisions.some((r) => /call to action/i.test(r.title))).toBe(true);
  });
  it("keeps values in range and every revision points at a real beat", () => {
    for (const s of SAMPLES) {
      const a = analyzeLocal(s.text);
      const ids = new Set(a.beats.map((b) => b.id));
      for (const b of a.beats) {
        expect(b.value).toBeGreaterThanOrEqual(-1);
        expect(b.value).toBeLessThanOrEqual(1);
        expect(b.reason.length).toBeGreaterThan(10);
      }
      for (const r of a.revisions) if (r.beatId !== null) expect(ids.has(r.beatId)).toBe(true);
      expect(a.star.ideas.length).toBe(3);
      expect(a.sparkline.score).toBeGreaterThanOrEqual(0);
      expect(a.sparkline.score).toBeLessThanOrEqual(100);
    }
  });
  it("throws a friendly error on empty text", () => {
    expect(() => analyzeLocal("")).toThrow(/no text/i);
  });
});
