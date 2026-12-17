"use client";
import { useEffect, useRef } from "react";
import type { Beat } from "../lib/types";

interface Props { script: string; beats: Beat[]; selectedId: number | null; onSelect: (id: number) => void }

export default function ScriptPanel({ script, beats, selectedId, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selectedId == null || !box.current) return;
    const el = box.current.querySelector<HTMLElement>('[data-beat="' + selectedId + '"]');
    if (el) box.current.scrollTo({ top: Math.max(0, el.offsetTop - 24), behavior: "smooth" });
  }, [selectedId]);

  const parts: React.ReactNode[] = [];
  let pos = 0;
  for (const b of beats) {
    if (b.start > pos) parts.push(<span key={"g" + b.id}>{script.slice(pos, b.start)}</span>);
    const sel = b.id === selectedId;
    parts.push(
      <span key={b.id} data-beat={b.id} className={"beat " + (b.type === "what_could_be" ? "beat-could" : "beat-is") + (sel ? " beat-selected" : "")} onClick={() => onSelect(b.id)}>
        <span className="beat-num" aria-hidden="true">{b.id}</span>
        {script.slice(b.start, b.end)}
      </span>,
    );
    pos = b.end;
  }
  if (pos < script.length) parts.push(<span key="tail">{script.slice(pos)}</span>);
  return (
    <div ref={box} className="script-panel" data-testid="script-panel" tabIndex={0} aria-label="Your script, split into beats">
      {parts}
    </div>
  );
}
