import type { Segment } from "./types";

interface Unit { start: number; end: number; words: number }

export const wordCount = (s: string): number => (s.match(/\S+/g) || []).length;

function trimRange(text: string, start: number, end: number): [number, number] | null {
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  return end > start ? [start, end] : null;
}

function unit(text: string, start: number, end: number): Unit | null {
  const r = trimRange(text, start, end);
  return r ? { start: r[0], end: r[1], words: wordCount(text.slice(r[0], r[1])) } : null;
}

/** Blocks of text separated by blank lines. */
export function paragraphs(text: string): Unit[] {
  const out: Unit[] = [];
  const re = /[^\n]*\S[^\n]*(?:\n(?![ \t]*(?:\n|$))[^\n]*)*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const u = unit(text, m.index, m.index + m[0].length);
    if (u) out.push(u);
  }
  return out;
}

function chunkWords(text: string, start: number, end: number, size: number): Unit[] {
  const out: Unit[] = [];
  const re = /\S+/g;
  const slice = text.slice(start, end);
  let m: RegExpExecArray | null;
  let cur: Unit | null = null;
  while ((m = re.exec(slice))) {
    const s = start + m.index;
    const e = s + m[0].length;
    if (!cur) cur = { start: s, end: e, words: 1 };
    else { cur.end = e; cur.words++; }
    if (cur.words >= size) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out;
}

/** Sentences inside [start, end). Very long run-on "sentences" (e.g. auto-captions) are cut into ~40-word pieces. */
export function splitSentences(text: string, start = 0, end = text.length): Unit[] {
  const out: Unit[] = [];
  const slice = text.slice(start, end);
  const re = /(?:[^.!?]|[.!?](?=[\w$%]))+(?:[.!?]+["')\]\u201D\u2019]*|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(slice))) {
    if (!m[0]) { re.lastIndex++; continue; }
    const u = unit(text, start + m.index, start + m.index + m[0].length);
    if (!u) continue;
    if (u.words > 60) out.push(...chunkWords(text, u.start, u.end, 40));
    else out.push(u);
  }
  return out;
}

/**
 * Split a talk into "beats" for the Sparkline. Paragraph breaks are respected;
 * long paragraphs are grouped sentence-by-sentence into beats of a target size.
 */
export function segmentScript(text: string, opts: { maxBeats?: number } = {}): Segment[] {
  const maxBeats = opts.maxBeats ?? 36;
  const paras = paragraphs(text);
  const total = paras.reduce((a, p) => a + p.words, 0);
  if (!total) return [];
  const target = Math.max(22, Math.min(90, Math.round(total / 14)));
  const groups: Unit[] = [];
  for (const p of paras) {
    if (p.words <= target * 2.2) { groups.push(p); continue; }
    let cur: Unit | null = null;
    for (const u of splitSentences(text, p.start, p.end)) {
      if (!cur) cur = { ...u };
      else if (cur.words + u.words <= target || cur.words < target * 0.5) { cur.end = u.end; cur.words += u.words; }
      else { groups.push(cur); cur = { ...u }; }
    }
    if (cur) groups.push(cur);
  }
  while (groups.length > maxBeats) {
    let best = 0;
    let bestWords = Infinity;
    for (let i = 0; i < groups.length - 1; i++) {
      const w = groups[i].words + groups[i + 1].words;
      if (w < bestWords) { bestWords = w; best = i; }
    }
    groups.splice(best, 2, { start: groups[best].start, end: groups[best + 1].end, words: bestWords });
  }
  return groups.map((g, i) => ({ id: i + 1, start: g.start, end: g.end, text: text.slice(g.start, g.end) }));
}
