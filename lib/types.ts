export type Mode = "what_is" | "what_could_be";
export type MarkerKind = "call_to_adventure" | "star_moment" | "call_to_action";

export interface Segment {
  id: number;
  start: number;
  end: number;
  text: string;
}

export interface Beat extends Segment {
  type: Mode;
  /** -1 (deep What Is) .. +1 (soaring What Could Be) */
  value: number;
  label: string;
  reason: string;
  markers: MarkerKind[];
}

export interface StarIdea {
  kind: string;
  idea: string;
}

export interface Revision {
  priority: "high" | "medium" | "low";
  title: string;
  detail: string;
  beatId: number | null;
  rewrite?: string;
  source: string;
}

export interface Analysis {
  engine: "local" | "ai";
  provider?: string;
  model?: string;
  beats: Beat[];
  bigIdea: { found: boolean; statement: string; beatId: number | null; draft: string; tip: string };
  sparkline: { score: number; verdict: string; transitions: number; whatIsShare: number; notes: string[] };
  star: { found: boolean; beatId: number | null; quote: string; why: string; ideas: StarIdea[] };
  revisions: Revision[];
  summary: string;
  notice?: string;
}

export const MARKER_LABELS: Record<MarkerKind, string> = {
  call_to_adventure: "Call to Adventure",
  star_moment: "S.T.A.R. Moment",
  call_to_action: "New Bliss / Call to Action",
};
