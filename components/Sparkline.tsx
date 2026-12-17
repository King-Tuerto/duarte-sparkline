"use client";
import type { Ref } from "react";
import type { Beat } from "../lib/types";

export const COLORS = {
  paper: "#FBF7EF",
  ink: "#1A1815",
  muted: "#4A443B",
  accent: "#1F3FBF",
  is: "#8A4B14",
  couldBand: "#E6ECFB",
  isBand: "#F2EADC",
  gold: "#E3A100",
  goldDark: "#6E4B00",
};

const W = 1200;
const H = 640;
const L = 110;
const R = 70;
const TOP = 130;
const BOT = 530;
const MID = (TOP + BOT) / 2;
const AMP = (BOT - TOP) / 2 - 34;
const SERIF = "Georgia, 'Iowan Old Style', 'Palatino Linotype', serif";
const SANS = "Verdana, 'Segoe UI', Arial, sans-serif";

interface Props {
  beats: Beat[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  svgRef?: Ref<SVGSVGElement>;
  title?: string;
}

function starPath(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push((cx + rr * Math.cos(rad)).toFixed(1) + "," + (cy + rr * Math.sin(rad)).toFixed(1));
  }
  return "M" + pts.join("L") + "Z";
}

export default function Sparkline({ beats, selectedId, onSelect, svgRef, title }: Props) {
  const n = beats.length;
  const pts = beats.map((b, i) => ({ b, x: n === 1 ? W / 2 : L + (i * (W - L - R)) / (n - 1), y: MID - b.value * AMP }));
  let d = "";
  if (pts.length) {
    d = "M" + pts[0].x.toFixed(1) + " " + pts[0].y.toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      d += " C" + [c1x, c1y, c2x, c2y, p2.x, p2.y].map((v) => v.toFixed(1)).join(" ");
    }
  }
  const showEvery = n > 24 ? 2 : 1;
  const adventure = pts.find((p) => p.b.markers.includes("call_to_adventure"));
  const action = pts.find((p) => p.b.markers.includes("call_to_action"));
  const star = pts.find((p) => p.b.markers.includes("star_moment"));
  const flagLabel = (p: { x: number }, text: string, key: string) => {
    const right = p.x > W - 330;
    return (
      <g key={key}>
        <line x1={p.x} y1={TOP - 22} x2={p.x} y2={BOT} stroke={COLORS.ink} strokeWidth={2} strokeDasharray="6 7" opacity={0.55} />
        <text x={right ? p.x + 6 : p.x - 6} y={TOP - 34} textAnchor={right ? "end" : "start"} fontFamily={SANS} fontSize={21} fontWeight={700} fill={COLORS.ink}>
          {right ? text + " \u25BE" : "\u25BE " + text}
        </text>
      </g>
    );
  };
  const starLabelY = star ? (star.y < MID - 40 ? star.y + 62 : star.y - 42) : 0;
  const starLabelX = star ? Math.max(L + 90, Math.min(W - R - 90, star.x)) : 0;

  return (
    <svg ref={svgRef} viewBox={"0 0 " + W + " " + H} width="100%" role="img" aria-labelledby="spark-title spark-desc" className="sparkline-svg" data-testid="sparkline" style={{ display: "block", height: "auto" }}>
      <title id="spark-title">{"Sparkline of the talk" + (title ? ": " + title : "")}</title>
      <desc id="spark-desc">{"A line moving between What Is (below the middle) and What Could Be (above) across " + n + " beats."}</desc>
      <rect x={0} y={0} width={W} height={H} fill={COLORS.paper} />
      <text x={L} y={48} fontFamily={SERIF} fontSize={32} fontWeight={700} fill={COLORS.ink}>{title ? (title.length > 60 ? title.slice(0, 58) + "\u2026" : title) : "Your Sparkline"}</text>
      <rect x={L - 20} y={TOP} width={W - L - R + 40} height={MID - TOP} fill={COLORS.couldBand} />
      <rect x={L - 20} y={MID} width={W - L - R + 40} height={BOT - MID} fill={COLORS.isBand} />
      <line x1={L - 20} y1={MID} x2={W - R + 20} y2={MID} stroke={COLORS.ink} strokeWidth={2} opacity={0.35} />
      <text transform={"translate(52 " + (TOP + MID) / 2 + ") rotate(-90)"} textAnchor="middle" fontFamily={SANS} fontSize={20} fontWeight={700} letterSpacing={2} fill={COLORS.accent}>WHAT COULD BE</text>
      <text transform={"translate(52 " + (MID + BOT) / 2 + ") rotate(-90)"} textAnchor="middle" fontFamily={SANS} fontSize={20} fontWeight={700} letterSpacing={2} fill={COLORS.is}>WHAT IS</text>
      {adventure && flagLabel(adventure, "Call to Adventure", "adv")}
      {action && flagLabel(action, "New Bliss / Call to Action", "act")}
      <path d={d} fill="none" stroke={COLORS.accent} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((p) => {
        const sel = p.b.id === selectedId;
        const isStar = p.b.markers.includes("star_moment");
        const color = p.b.type === "what_could_be" ? COLORS.accent : COLORS.is;
        const label = "Beat " + p.b.id + ", " + (p.b.type === "what_could_be" ? "What Could Be" : "What Is") + ": " + p.b.label;
        return (
          <g key={p.b.id} role="button" tabIndex={0} aria-label={label} aria-pressed={sel} data-beat-node={p.b.id} className="spark-node"
            onClick={() => onSelect(p.b.id)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(p.b.id); } }}
            style={{ cursor: "pointer" }}>
            <circle cx={p.x} cy={p.y} r={26} fill="transparent" />
            {sel && <circle cx={p.x} cy={p.y} r={isStar ? 34 : 22} fill="none" stroke={COLORS.ink} strokeWidth={3} />}
            {isStar ? (
              <path d={starPath(p.x, p.y, sel ? 30 : 26)} fill={COLORS.gold} stroke={COLORS.goldDark} strokeWidth={3} strokeLinejoin="round" />
            ) : (
              <circle cx={p.x} cy={p.y} r={sel ? 14 : 11} fill={sel ? color : "#FFFFFF"} stroke={color} strokeWidth={5} />
            )}
          </g>
        );
      })}
      {star && (
        <text x={starLabelX} y={starLabelY} textAnchor="middle" fontFamily={SANS} fontSize={22} fontWeight={700} fill={COLORS.goldDark} stroke={COLORS.paper} strokeWidth={7} paintOrder="stroke" style={{ pointerEvents: "none" }}>
          {"\u2605 S.T.A.R. Moment"}
        </text>
      )}
      {pts.map((p, i) => (i % showEvery === 0 || i === n - 1) && (
        <text key={"n" + p.b.id} x={p.x} y={BOT + 36} textAnchor="middle" fontFamily={SANS} fontSize={19} fontWeight={p.b.id === selectedId ? 700 : 400} fill={COLORS.muted}>{p.b.id}</text>
      ))}
      <text x={L} y={BOT + 72} fontFamily={SANS} fontSize={17} fill={COLORS.muted}>{"Beats in order \u2192   \u00B7   Sparkline & S.T.A.R. model: Nancy Duarte, Resonate   \u00B7   Sparkline Coach by King Tuerto"}</text>
    </svg>
  );
}
