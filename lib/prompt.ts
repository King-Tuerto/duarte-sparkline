import type { Segment } from "./types";

export const AI_JSON_SCHEMA = {
  type: "object",
  required: ["beats", "markers", "bigIdea", "sparkline", "star", "revisions", "summary"],
  properties: {
    beats: {
      type: "array",
      description: "One entry per numbered beat, in order.",
      items: {
        type: "object",
        required: ["id", "type", "intensity", "label", "reason"],
        properties: {
          id: { type: "integer" },
          type: { type: "string", enum: ["what_is", "what_could_be"] },
          intensity: { type: "number", description: "0 to 1: how strongly this beat sits in its mode." },
          label: { type: "string", description: "2-6 word label for the beat." },
          reason: { type: "string", description: "One sentence: why this beat is What Is or What Could Be." },
        },
      },
    },
    markers: {
      type: "object",
      required: ["callToAdventure", "starMoment", "callToAction"],
      properties: {
        callToAdventure: { type: ["integer", "null"] },
        starMoment: { type: ["integer", "null"] },
        callToAction: { type: ["integer", "null"] },
      },
    },
    bigIdea: {
      type: "object",
      required: ["found", "statement", "beatId", "draft", "tip"],
      properties: {
        found: { type: "boolean" },
        statement: { type: "string", description: "The talk's Big Idea as stated (quote it), or empty if missing." },
        beatId: { type: ["integer", "null"] },
        draft: { type: "string", description: "A stronger one-sentence Big Idea: point of view + what's at stake." },
        tip: { type: "string" },
      },
    },
    sparkline: {
      type: "object",
      required: ["score", "verdict", "notes"],
      properties: {
        score: { type: "number", description: "0-100 contrast/oscillation health." },
        verdict: { type: "string" },
        notes: { type: "array", items: { type: "string" }, maxItems: 5 },
      },
    },
    star: {
      type: "object",
      required: ["found", "beatId", "why", "ideas"],
      properties: {
        found: { type: "boolean" },
        beatId: { type: ["integer", "null"] },
        why: { type: "string" },
        ideas: {
          type: "array", minItems: 2, maxItems: 3,
          items: { type: "object", required: ["kind", "idea"], properties: { kind: { type: "string" }, idea: { type: "string" } } },
        },
      },
    },
    revisions: {
      type: "array", maxItems: 8,
      items: {
        type: "object",
        required: ["priority", "title", "detail", "beatId", "source"],
        properties: {
          priority: { type: "string", enum: ["high", "medium", "low"] },
          title: { type: "string" },
          detail: { type: "string" },
          beatId: { type: ["integer", "null"] },
          rewrite: { type: "string", description: "A concrete suggested rewrite or line to add." },
          source: { type: "string", enum: ["Resonate", "slide:ology", "DataStory", "Slidedocs"] },
        },
      },
    },
    summary: { type: "string", description: "Two encouraging, honest sentences of overall coaching." },
  },
} as const;

export const SYSTEM_PROMPT = [
  "You are a warm, honest presentation coach for university students. You apply Nancy Duarte's storytelling model from her books Resonate, slide:ology, DataStory and Slidedocs.",
  "Key ideas: great talks move back and forth between WHAT IS (the current reality, the problem, the status quo) and WHAT COULD BE (the vision, the possibility, the better future), forming a 'Sparkline'.",
  "The first clear turn from What Is to What Could Be is the Call to Adventure. The end should describe the New Bliss and give a clear Call to Action.",
  "A S.T.A.R. moment is Something They'll Always Remember: a memorable dramatization, a repeatable sound bite, an evocative visual, an emotive story, or a shocking statistic.",
  "The Big Idea is one complete sentence that states the speaker's point of view and what is at stake. The audience is the hero; the speaker is the mentor.",
  "Slides should be simple billboards (about 3 seconds to grasp), never a teleprompter; detail belongs in speaker notes or a separate handout (slidedoc). Data should be turned into meaning.",
  "The talk has already been split into numbered beats. Classify EVERY beat by its id. Quote the talk where useful, be specific and practical, keep each field concise, and tie revisions to beat ids.",
  "Return only JSON that matches the schema. No prose outside the JSON.",
].join("\n");

export function buildUserPrompt(segments: Segment[]): string {
  return "Here is the talk, split into numbered beats:\n\n" + segments.map((s) => "[" + s.id + "] " + s.text.replace(/\s+/g, " ").trim()).join("\n\n") + "\n\nAnalyze it and return the JSON.";
}
