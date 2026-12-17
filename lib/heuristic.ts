import type { Analysis, Beat, Revision, Segment, StarIdea } from "./types";
import { segmentScript, splitSentences, wordCount } from "./segment";

/*
 * Quick Local Analysis: a transparent, rule-based reading of a talk using
 * Nancy Duarte's Sparkline idea (What Is vs. What Could Be) and S.T.A.R. moment.
 * It is a coaching aid, not a judge: it looks for language signals only.
 */

type Rule = [RegExp, number];

const IS_RULES: Rule[] = [
  [/\b(today|currently|right now|nowadays|at the moment|this year|last year|these days)\b/gi, 1.0],
  [/\b(problems?|struggl\w*|pain\w*|broken|fail\w*|lost|lose|losing|wast\w*|stuck|frustrat\w*|hard|difficult|crisis|risks?|expensive|slow|alone|tired|afraid|fear\w*|worr\w*|ignored|overwhelm\w*|empty|hungry|debt|sick|behind|trash|garbage|thrown away|throw away|throws away|dropp\w* out|quit|closed|locked)\b/gi, 1.0],
  [/\b(can't|cannot|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|haven't|hasn't|no one|nobody|nothing)\b/gi, 0.6],
  [/\b(still|every (day|night|week|month|year|semester)|most of us|the reality|status quo|the way (it is|things are)|as it stands)\b/gi, 0.9],
  [/\b(was|were|used to|had to)\b/gi, 0.3],
];

const COULD_RULES: Rule[] = [
  [/\b(imagine|picture (this|a|it)|what if|envision|dream\w*|vision)\b/gi, 1.6],
  [/\b(could|would|will|might|someday|tomorrow|future|soon|one day|next (year|semester|decade))\b/gi, 0.6],
  [/\bcan\b(?!'t)/gi, 0.4],
  [/\b(changed|improv\w*|saved|doubled|tripled|proud|works|worked|success\w*)\b/gi, 0.7],
  [/\b(possible|possibilit\w*|better|instead|new|transform\w*|free|freedom|finally|together|hope\w*|opportunit\w*|solutions?|solv\w*|build|create|grow\w*|thrive|unlock|empower\w*|bright\w*|change the|open)\b/gi, 0.9],
  [/\b(we can|you can|let's|let us|it's time|there is a way|here's how|what could be)\b/gi, 1.2],
];

const CTA_RE = /\b(join( us)?|sign up|start (today|tonight|this week|now)|commit|i ask (you|each of you)|i'm asking you|i invite you|i challenge you|your turn|take the first step|starting (today|tomorrow|now|tonight|this week)|let's (go|begin|start|do this|build|make)|will you|vote|download|invest|back us|support us|pledge|scan the code|try it)\b/i;
const STAT_RE = /(\$?\d[\d,]*(?:\.\d+)?\s*(?:%|percent|million|billion|thousand|pounds|hours|days|times|x)\b|\b(?:one|two|three|four|five|six|seven|eight|nine|ten) (?:in|out of) (?:every )?(?:\d+|two|three|four|five|six|seven|eight|nine|ten|a hundred|a thousand)\b)/gi;
const VIVID_RE = /\b(imagine|picture|hold(?:ing)? up|in my hand|look at|this (?:bag|box|jar|photo|picture|bottle|key|card)|let me show|watch (?:this|what)|close your eyes|smell|taste|hear)\b/gi;
const EMO_RE = /\b(heart|tears?|cr(?:y|ied)|mother|mom|father|dad|grandm\w*|grandf\w*|child(?:ren)?|kids?|died|love|scared|proud|ashamed|hug\w*)\b/gi;
const TELEPROMPTER_RE = /\b(next slide|as you can see|this slide|on this slide|on the slide|bullet points?|let me read|i'll read|the slide says)\b/gi;
const BIG_POV_RE = /\b(we (?:must|need to|have to|can no longer)|should|must|i believe|the (?:point|truth|answer|key|lesson) is|here's the truth|this is why|my (?:idea|message|point) is|it's time to|we deserve|everyone deserves|deserves? to)\b/i;
const BIG_STAKES_RE = /\b(or else|otherwise|because|so that|if we don't|before it's too late|unless|at stake|costs? us|lose|risk|every (?:day|year|semester))\b/i;

const STOP = new Set(("a about above after again against all also am an and any are as at be because been before being below between both but by can can't cannot could did do does doing don't down during each every few for from further get got had has have having he her here hers him his how i i'm if in into is it it's its itself just let's like make many me more most much my myself no nor not now of off on once one only or other our ours out over own really right same she should so some such than that that's the their theirs them then there there's these they they're thing things think this those through to too under until up us very was we we're were what when where which while who why will with would you your yours yourself going know want said say see way well first time back even still need people today year years day days").split(" "));

export const norm = (s: string): string => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
/** Normalized text with slide-narration phrases removed (so "as you can see" isn't read as vision). */
const clean = (s: string): string => norm(s).replace(TELEPROMPTER_RE, " ");

function ruleScore(text: string, rules: Rule[]): { score: number; hits: string[] } {
  let score = 0;
  const hits: string[] = [];
  for (const [re, w] of rules) {
    const m = text.match(re);
    if (!m) continue;
    score += Math.min(m.length, 3) * w;
    for (const h of m) {
      const k = h.toLowerCase();
      if (!hits.includes(k) && hits.length < 4) hits.push(k);
    }
  }
  return { score, hits };
}

function quoteList(words: string[]): string {
  return words.map((w) => "\u201C" + w + "\u201D").join(", ");
}

export function snippet(text: string, words = 8): string {
  const w = text.replace(/\s+/g, " ").trim().split(" ");
  return w.length <= words ? w.join(" ") : w.slice(0, words).join(" ") + "\u2026";
}

export function keywords(text: string, count = 3): string[] {
  const freq = new Map<string, number>();
  for (const raw of norm(text).toLowerCase().match(/[a-z][a-z'-]{3,}/g) || []) {
    const w = raw.replace(/'s$/, "");
    if (STOP.has(w)) continue;
    freq.set(w, (freq.get(w) || 0) + 1);
  }
  return [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, count).map((e) => e[0]);
}

function repeatedOpenings(text: string): Set<string> {
  const counts = new Map<string, number>();
  for (const s of splitSentences(text)) {
    const words = clean(text.slice(s.start, s.end)).toLowerCase().replace(/[^a-z' ]/g, " ").split(/\s+/).filter(Boolean).slice(0, 3);
    if (words.length < 3 || !words.some((w) => w.length > 3 && !STOP.has(w))) continue;
    const k = words.join(" ");
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return new Set([...counts.entries()].filter((e) => e[1] >= 2).map((e) => e[0]));
}

interface StarScore { score: number; kinds: string[] }

function starScore(text: string, pos: number, repeated: Set<string>): StarScore {
  const t = clean(text);
  let score = 0;
  const kinds: string[] = [];
  const stats = t.match(STAT_RE);
  if (stats) { score += 2 * Math.min(stats.length, 2); kinds.push("a striking number"); }
  const vivid = t.match(VIVID_RE);
  if (vivid) { score += 1.5; kinds.push("a vivid image or demonstration"); }
  const emo = t.match(EMO_RE);
  if (emo) { score += 1; kinds.push("an emotional, human moment"); }
  const sentences = splitSentences(t);
  if (sentences.some((s) => s.words > 0 && s.words <= 7)) { score += 0.5; kinds.push("a short, punchy line"); }
  if (/!/.test(t)) score += 0.5;
  const lower = t.toLowerCase();
  for (const r of repeated) {
    if (lower.includes(r)) { score += 1.5; kinds.push("a repeated phrase the audience can remember"); break; }
  }
  if (pos >= 0.25 && pos <= 0.9) score *= 1.25;
  return { score, kinds };
}

export function analyzeLocal(script: string, segs?: Segment[]): Analysis {
  const segments = segs ?? segmentScript(script);
  const n = segments.length;
  if (!n) throw new Error("There is no text to analyze yet.");
  const repeated = repeatedOpenings(script);

  const beats: Beat[] = segments.map((s) => {
    const t = clean(s.text);
    const is = ruleScore(t, IS_RULES);
    const could = ruleScore(t, COULD_RULES);
    if (CTA_RE.test(t)) { could.score += 1; could.hits.push("call to action"); }
    const d = could.score - is.score;
    let value: number;
    let reason: string;
    if (is.score === 0 && could.score === 0) {
      value = -0.12;
      reason = "Mostly neutral facts or description, so it reads as the present situation (What Is). Facts alone feel flat; give them a feeling or a contrast.";
    } else if (Math.abs(d) < 0.35) {
      value = -0.15;
      reason = "Mixed signals: present-day words (" + quoteList(is.hits) + ") and future words (" + quoteList(could.hits) + ") cancel out. Make this beat lean clearly one way.";
    } else {
      value = Math.tanh(d / 2.2);
      if (Math.abs(value) < 0.2) value = value < 0 ? -0.2 : 0.2;
      reason = d > 0
        ? "Leans What Could Be: vision and possibility language such as " + quoteList(could.hits) + "."
        : "Leans What Is: present-reality or problem language such as " + quoteList(is.hits) + ".";
    }
    return { ...s, type: value > 0 ? "what_could_be" : "what_is", value: Math.round(value * 100) / 100, label: snippet(s.text, 7), reason, markers: [] };
  });

  // Call to action / New Bliss
  let ctaIdx = -1;
  for (let i = n - 1; i >= Math.floor(n * 0.6); i--) {
    if (CTA_RE.test(norm(beats[i].text))) { ctaIdx = i; break; }
  }
  const ctaFound = ctaIdx >= 0;
  if (!ctaFound) ctaIdx = n - 1;

  // Call to adventure: the first clear turn from What Is to What Could Be
  let ctaAdv: number | null = null;
  for (let i = 1; i < ctaIdx; i++) {
    if (beats[i].type === "what_could_be" && beats[i - 1].type === "what_is") { ctaAdv = i; break; }
  }
  if (ctaAdv !== null && ctaAdv / Math.max(1, n - 1) > 0.6) ctaAdv = null;

  // S.T.A.R. moment
  let starIdx = -1;
  let best: StarScore = { score: 0, kinds: [] };
  beats.forEach((b, i) => {
    const s = starScore(b.text, n > 1 ? i / (n - 1) : 0.5, repeated);
    if (s.score > best.score) { best = s; starIdx = i; }
  });
  const starFound = best.score >= 3 && starIdx >= 0;

  if (ctaAdv !== null) beats[ctaAdv].markers.push("call_to_adventure");
  if (starFound) beats[starIdx].markers.push("star_moment");
  beats[ctaIdx].markers.push("call_to_action");

  // Sparkline health
  const signs = beats.map((b) => (b.type === "what_could_be" ? 1 : -1));
  let transitions = 0;
  let longest = 1;
  let longestStart = 0;
  let run = 1;
  for (let i = 1; i < n; i++) {
    if (signs[i] !== signs[i - 1]) { transitions++; run = 1; }
    else { run++; if (run > longest) { longest = run; longestStart = i - run + 1; } }
  }
  const whatIsShare = signs.filter((s) => s < 0).length / n;
  const osc = n > 1 ? Math.min(1, transitions / Math.max(2, (n - 1) * 0.45)) : 0;
  const balance = 1 - Math.min(1, Math.abs(whatIsShare - 0.5) * 2);
  const amp = beats.reduce((a, b) => a + Math.abs(b.value), 0) / n;
  const startIs = signs[0] < 0 ? 1 : 0;
  const endCould = signs[n - 1] > 0 ? 1 : 0;
  const score = Math.round(100 * (0.4 * osc + 0.2 * balance + 0.2 * Math.min(1, amp / 0.6) + 0.1 * startIs + 0.1 * endCould));
  const verdict = score >= 75 ? "Strong contrast: the talk moves between What Is and What Could Be."
    : score >= 50 ? "Some movement: sharpen the contrast so the audience feels the gap."
    : "Mostly flat: the talk stays in one place for too long.";
  const notes: string[] = [];
  notes.push(transitions + " turn" + (transitions === 1 ? "" : "s") + " between What Is and What Could Be across " + n + " beats.");
  notes.push(Math.round(whatIsShare * 100) + "% What Is / " + Math.round((1 - whatIsShare) * 100) + "% What Could Be.");
  if (longest >= 3) notes.push("Longest stretch without a turn: " + longest + " beats in a row (beats " + (longestStart + 1) + "\u2013" + (longestStart + longest) + ").");
  notes.push(startIs ? "Opens in What Is: good, the audience recognizes their world first." : "Opens in What Could Be: consider grounding the audience in What Is first.");
  notes.push(endCould ? "Ends in What Could Be: the New Bliss lands." : "Ends in What Is: finish on the better future, not the problem.");

  // Big Idea
  let bigBest = { score: 0, start: 0, end: 0 };
  for (const s of splitSentences(script)) {
    const t = norm(script.slice(s.start, s.end));
    let sc = 0;
    if (BIG_POV_RE.test(t)) sc += 2;
    if (BIG_STAKES_RE.test(t)) sc += 1;
    if (s.words >= 8 && s.words <= 35) sc += 0.5;
    if (sc > bigBest.score) bigBest = { score: sc, start: s.start, end: s.end };
  }
  const bigFound = bigBest.score >= 2.5;
  const kw = keywords(script, 3);
  const beatAt = (pos: number): number | null => {
    const b = beats.find((x) => pos >= x.start && pos < x.end);
    return b ? b.id : null;
  };
  const bigIdea = {
    found: bigFound,
    statement: bigFound ? script.slice(bigBest.start, bigBest.end).replace(/\s+/g, " ").trim() : "",
    beatId: bigFound ? beatAt(bigBest.start) : null,
    draft: "We should [what you want the audience to believe or do about " + (kw.slice(0, 2).join(" and ") || "your topic") + "], because [what they gain, or what it costs them if nothing changes].",
    tip: "Duarte's Big Idea is one complete sentence with your point of view and what is at stake. If you can't say it in one breath, the audience can't repeat it.",
  };

  // S.T.A.R. ideas tailored to the talk
  const statMatch = norm(script).match(STAT_RE);
  const topic = kw[0] || "your topic";
  const ideas: StarIdea[] = [];
  if (statMatch) {
    ideas.push({ kind: "Shocking statistic", idea: "Give \u201C" + statMatch[0].trim() + "\u201D its own moment: pause, show only that number full-screen, then say what it means for the people in this room." });
  } else {
    ideas.push({ kind: "Emotive story", idea: "Tell a 30-second story about one real person who lives the What Is today, then show how their day changes in the What Could Be." });
  }
  ideas.push({ kind: "Repeatable sound bite", idea: "Turn your Big Idea into a 5\u20137 word line about " + (kw.slice(0, 2).join(" and ") || topic) + " and say it three times: early, at the turn, and in your close." });
  ideas.push({ kind: "Evocative visual or dramatization", idea: "Bring one prop or one photo that makes \u201C" + topic + "\u201D physical. Let the audience see it before you explain it, and stay silent for two seconds." });

  const star = {
    found: starFound,
    beatId: starFound ? beats[starIdx].id : null,
    quote: starFound ? snippet(beats[starIdx].text, 40) : "",
    why: starFound
      ? "Beat " + beats[starIdx].id + " is the strongest candidate because it has " + best.kinds.slice(0, 3).join(", ") + ". Make it bigger: slow down, give it silence, and build a slide that shows just this."
      : "No clear S.T.A.R. moment yet. Nothing stands out as Something They'll Always Remember: a dramatic number, a vivid demonstration, a memorable phrase, or an emotional story.",
    ideas,
  };

  // Revisions
  const rev: Revision[] = [];
  if (!bigFound) rev.push({ priority: "high", title: "State your Big Idea in one sentence", detail: "The talk never says its main point as one clear claim with stakes. Write it, then say it early (around the Call to Adventure) and again near the end.", beatId: ctaAdv !== null ? beats[ctaAdv].id : 1, rewrite: bigIdea.draft, source: "Resonate" });
  if (score < 50) {
    const streakBeat = beats[longestStart];
    rev.push({ priority: "high", title: "Build more contrast", detail: "The audience feels a story when it moves back and forth between how things are and how they could be. Right now the talk stays in one mode for long stretches.", beatId: streakBeat.id,
      rewrite: streakBeat.type === "what_is" ? "After this beat, add a turn: \u201CBut imagine if\u2026\u201D and describe the better future in one concrete picture." : "Before this beat, ground the vision in reality: \u201CHere's what actually happens today\u2026\u201D with one real example.", source: "Resonate" });
  } else if (longest >= 3) {
    rev.push({ priority: "medium", title: "Break up a long one-note stretch", detail: "Beats " + (longestStart + 1) + "\u2013" + (longestStart + longest) + " stay in the same mode. Insert a contrasting beat in the middle so the line keeps moving.", beatId: beats[longestStart].id, source: "Resonate" });
  }
  if (!startIs) rev.push({ priority: "medium", title: "Open with What Is", detail: "Start where the audience is: a familiar problem or moment they recognize. The vision lands harder once they feel the gap.", beatId: 1, rewrite: "\u201CRight now, most of you\u2026\u201D (describe the everyday reality in one concrete sentence).", source: "Resonate" });
  if (ctaAdv === null) rev.push({ priority: "medium", title: "Make the turn obvious (Call to Adventure)", detail: "There is no clear early moment where the talk turns from the problem to the possibility. Mark it with a strong contrast line.", beatId: Math.min(n, 2), rewrite: "\u201CIt doesn't have to be this way.\u201D", source: "Resonate" });
  if (!starFound) rev.push({ priority: "high", title: "Create a S.T.A.R. moment", detail: "Plan one moment people will repeat afterwards. See the S.T.A.R. ideas above for options built from your talk.", beatId: beats[Math.min(n - 1, Math.floor(n * 0.6))].id, source: "Resonate" });
  if (!ctaFound) rev.push({ priority: "high", title: "End with a clear call to action", detail: "The ending doesn't ask the audience to do anything specific. Give one action, a deadline, and the reward (the New Bliss).", beatId: beats[n - 1].id, rewrite: "\u201CStarting this week, I'm asking you to\u2026 Picture what happens when we do.\u201D", source: "Resonate" });
  else if (!endCould) rev.push({ priority: "medium", title: "Land on the New Bliss", detail: "Your last words describe the problem. Finish with the better world your audience will help create.", beatId: beats[n - 1].id, source: "Resonate" });
  const tele = norm(script).match(TELEPROMPTER_RE);
  if (tele) {
    const tb = beats.find((b) => new RegExp(TELEPROMPTER_RE.source, "i").test(norm(b.text)));
    rev.push({ priority: "high", title: "Stop narrating the slides", detail: "Phrases like " + quoteList([...new Set(tele.map((t) => t.toLowerCase()))].slice(0, 3)) + " mean the slides are acting as a teleprompter. Slides should be billboards the audience gets in about 3 seconds while you do the talking.", beatId: tb ? tb.id : null, rewrite: "Delete the phrase and show one image or one number that supports what you are saying.", source: "slide:ology" });
  }
  const dense = beats.find((b) => wordCount(b.text) > 90);
  if (dense) rev.push({ priority: "medium", title: "Simplify a dense passage", detail: "Beat " + dense.id + " packs in a lot. If it needs many words on a slide, move the detail to a handout (a slidedoc) and show just one picture or number on screen.", beatId: dense.id, source: "Slidedocs" });
  const numberBeats = beats.filter((b) => (norm(b.text).match(/\d[\d,.]*/g) || []).length >= 2);
  if (numberBeats.length >= 3) rev.push({ priority: "medium", title: "Turn numbers into meaning", detail: "Several beats stack numbers. Pick the one number that matters most, compare it to something familiar, and say what it means for the audience.", beatId: numberBeats[0].id, rewrite: "\u201CThat's like\u2026\u201D (compare the number to something everyone can picture).", source: "DataStory" });
  const iCount = (script.match(/\b(I|me|my|mine)\b/g) || []).length;
  const youCount = (script.match(/\b(you|your|yours)\b/gi) || []).length;
  if (iCount >= 8 && iCount > youCount * 2) rev.push({ priority: "medium", title: "Make the audience the hero", detail: "The talk says I/me/my " + iCount + " times and you/your " + youCount + " times. In Duarte's model you are the mentor and the audience is the hero. Reframe around what they will do and gain.", beatId: null, source: "Resonate" });
  rev.push({ priority: "low", title: "One idea per slide, minimal words", detail: "For each beat, plan a slide with one image, one number, or up to about 10 words. Put the detail in your speaker notes, not on the screen.", beatId: null, source: "slide:ology" });
  const order = { high: 0, medium: 1, low: 2 };
  rev.sort((a, b) => order[a.priority] - order[b.priority]);

  return {
    engine: "local",
    beats,
    bigIdea,
    sparkline: { score, verdict, transitions, whatIsShare: Math.round(whatIsShare * 100) / 100, notes },
    star,
    revisions: rev.slice(0, 8),
    summary: n + " beats \u00B7 contrast score " + score + "/100 \u00B7 " + (starFound ? "S.T.A.R. moment found at beat " + beats[starIdx].id : "no clear S.T.A.R. moment yet") + ".",
  };
}
