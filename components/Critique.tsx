"use client";
import type { Analysis } from "../lib/types";

interface Props { analysis: Analysis; onShow: (id: number) => void }

function BeatLink({ id, onShow }: { id: number | null; onShow: (id: number) => void }) {
  if (id == null) return null;
  return <button type="button" className="link-btn" onClick={() => onShow(id)}>{"Show beat " + id + " \u2192"}</button>;
}

export default function Critique({ analysis: a, onShow }: Props) {
  const scoreClass = a.sparkline.score >= 75 ? "good" : a.sparkline.score >= 50 ? "ok" : "low";
  return (
    <div className="critique">
      <article className="card">
        <p className="eyebrow">1 · Big Idea check</p>
        <h3>{a.bigIdea.found ? "Your Big Idea" : "No clear Big Idea yet"}</h3>
        {a.bigIdea.found ? <blockquote>{a.bigIdea.statement}</blockquote> : <p>We couldn't find one sentence that states your point of view and what's at stake.</p>}
        <p className="label">{a.bigIdea.found ? "Make it even sharper:" : "Try writing it like this:"}</p>
        <p className="draft">{a.bigIdea.draft}</p>
        <p className="tip">{a.bigIdea.tip}</p>
        <BeatLink id={a.bigIdea.beatId} onShow={onShow} />
      </article>

      <article className="card">
        <p className="eyebrow">2 · Sparkline health</p>
        <div className="score-row">
          <div className={"score " + scoreClass} aria-label={"Contrast score " + a.sparkline.score + " out of 100"}>
            <span className="score-num">{a.sparkline.score}</span><span className="score-of">/100</span>
          </div>
          <h3>{a.sparkline.verdict}</h3>
        </div>
        <ul className="notes">{a.sparkline.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
      </article>

      <article className="card card-star">
        <p className="eyebrow">3 · S.T.A.R. moment</p>
        <h3>{a.star.found ? "\u2605 Your strongest moment" : "No S.T.A.R. moment yet"}</h3>
        {a.star.found && <blockquote>{a.star.quote}</blockquote>}
        <p>{a.star.why}</p>
        <BeatLink id={a.star.beatId} onShow={onShow} />
        <p className="label">Ideas to make one unforgettable:</p>
        <ol className="ideas">{a.star.ideas.map((s, i) => <li key={i}><strong>{s.kind}.</strong> {s.idea}</li>)}</ol>
      </article>

      <article className="card card-wide">
        <p className="eyebrow">4 · Revisions, most important first</p>
        <ol className="revisions">
          {a.revisions.map((r, i) => (
            <li key={i} className={"rev rev-" + r.priority}>
              <div className="rev-head">
                <span className={"pill pill-" + r.priority}>{r.priority === "high" ? "Do first" : r.priority === "medium" ? "Next" : "Polish"}</span>
                <strong>{r.title}</strong>
                <span className="source">{r.source}</span>
              </div>
              <p>{r.detail}</p>
              {r.rewrite && <p className="rewrite"><span>Try:</span> {r.rewrite}</p>}
              <BeatLink id={r.beatId} onShow={onShow} />
            </li>
          ))}
        </ol>
      </article>
    </div>
  );
}
