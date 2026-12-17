"use client";
import { useEffect, useRef, useState } from "react";
import { analyzeLocal } from "../lib/heuristic";
import { SAMPLES } from "../lib/samples";
import type { Analysis, Beat } from "../lib/types";
import { MARKER_LABELS } from "../lib/types";
import { downloadPng, downloadSvg } from "../lib/export";
import Sparkline from "./Sparkline";
import ScriptPanel from "./ScriptPanel";
import Critique from "./Critique";

type Engine = "local" | "ai";
interface Config { serverAi: boolean; provider: string | null; model: string | null; passcodeRequired: boolean }
interface Result { analysis: Analysis; script: string; title: string }

const PROVIDER_NAMES: Record<string, string> = { anthropic: "Anthropic (Claude)", openai: "OpenAI", xai: "xAI (Grok)" };

export default function App() {
  const [script, setScript] = useState("");
  const [title, setTitle] = useState("");
  const [engine, setEngine] = useState<Engine>("local");
  const [config, setConfig] = useState<Config | null>(null);
  const [passcode, setPasscode] = useState("");
  const [ownKey, setOwnKey] = useState("");
  const [ownProvider, setOwnProvider] = useState("anthropic");
  const [ytUrl, setYtUrl] = useState("");
  const [busy, setBusy] = useState<"" | "analyze" | "youtube" | "file">("");
  const [status, setStatus] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const sparkRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/config").then((r) => r.json()).then(setConfig).catch(() => setConfig({ serverAi: false, provider: null, model: null, passcodeRequired: false }));
  }, []);

  useEffect(() => {
    if (result) resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [result]);

  function loadText(text: string, label: string) {
    setScript(text);
    setTitle(label);
    setStatus({ kind: "info", text: "Loaded \u201C" + label + "\u201D. Press Analyze my talk when you're ready." });
  }

  async function onFile(file: File) {
    setStatus(null);
    const name = file.name.toLowerCase();
    const label = file.name.replace(/\.[^.]+$/, "");
    if (name.endsWith(".txt") || name.endsWith(".md")) { loadText(await file.text(), label); return; }
    if (!name.endsWith(".docx")) { setStatus({ kind: "error", text: "Please choose a .txt, .md, or .docx file." }); return; }
    setBusy("file");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/extract", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "We couldn't read that file.");
      loadText(data.text, label);
    } catch (e) {
      setStatus({ kind: "error", text: (e as Error).message });
    } finally { setBusy(""); }
  }

  async function getTranscript() {
    if (!ytUrl.trim()) { setStatus({ kind: "error", text: "Paste a YouTube link first." }); return; }
    setBusy("youtube");
    setStatus({ kind: "info", text: "Getting the transcript from YouTube\u2026" });
    try {
      const res = await fetch("/api/youtube?url=" + encodeURIComponent(ytUrl.trim()));
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "We couldn't get that transcript. Please paste it instead.");
      loadText(data.transcript, data.title || "YouTube talk");
    } catch (e) {
      setStatus({ kind: "error", text: (e as Error).message });
    } finally { setBusy(""); }
  }

  async function analyze() {
    setStatus(null);
    const text = script;
    if (text.trim().length < 80) { setStatus({ kind: "error", text: "Paste a bit more of your talk first (at least a few sentences), or try a sample." }); return; }
    const label = title || "My talk";
    const show = (a: Analysis) => {
      setResult({ analysis: a, script: text, title: label });
      setSelected(a.star.beatId ?? a.beats[0]?.id ?? null);
    };
    if (engine === "local") {
      try { show(analyzeLocal(text)); } catch (e) { setStatus({ kind: "error", text: (e as Error).message }); }
      return;
    }
    setBusy("analyze");
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ script: text, passcode: passcode || undefined, apiKey: ownKey || undefined, provider: ownKey ? ownProvider : undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI coaching failed.");
      show(data.analysis);
    } catch (e) {
      const a = analyzeLocal(text);
      a.notice = "AI coaching didn't run: " + (e as Error).message + " Showing the Quick Local Analysis instead.";
      show(a);
    } finally { setBusy(""); }
  }

  function showBeat(id: number) {
    setSelected(id);
    sparkRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const a = result?.analysis;
  const sel: Beat | undefined = a?.beats.find((b) => b.id === selected);
  const fileBase = (result?.title || "sparkline").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "sparkline";
  const aiReady = !!config?.serverAi || !!ownKey.trim();

  return (
    <div className="page">
      <a className="skip" href="#input">Skip to the script box</a>
      <header className="masthead">
        <p className="kicker">For speakers, students &amp; teachers</p>
        <h1>Sparkline Coach</h1>
        <p className="lede">See the shape of your talk: <strong className="t-is">What Is</strong> vs. <strong className="t-could">What Could Be</strong>. Find your <strong className="t-star">{"\u2605 S.T.A.R. moment"}</strong>. Get clear advice to make it land.</p>
        <p className="credit-line">Inspired by <strong>Nancy Duarte</strong>&rsquo;s books <em>Resonate</em>, <em>slide:ology</em>, <em>DataStory</em> &amp; <em>Slidedocs</em>. Tool created by <strong>King Tuerto</strong>.</p>
      </header>

      <main>
        <section className="panel" id="input" aria-labelledby="step1">
          <h2 id="step1"><span className="step">1</span> Bring your talk</h2>

          <div className="samples">
            <p className="label">No talk handy? Try a sample:</p>
            <div className="sample-grid">
              {SAMPLES.map((s) => (
                <button key={s.id} type="button" className="sample" data-sample={s.id} onClick={() => loadText(s.text, s.title)}>
                  <strong>{s.title}</strong>
                  <span>{s.blurb}</span>
                </button>
              ))}
            </div>
          </div>

          <label htmlFor="script" className="label">Paste your script, draft, or transcript</label>
          <textarea id="script" value={script} onChange={(e) => { setScript(e.target.value); if (!e.target.value) setTitle(""); }} placeholder="Paste your talk here. Leave a blank line between paragraphs; each paragraph becomes a beat." rows={12} spellCheck />
          <p className="hint">{script.trim() ? script.trim().split(/\s+/).length + " words" : "Tip: blank lines between paragraphs help us find your beats."}</p>

          <div className="alt-inputs">
            <div className="alt">
              <p className="label">Or upload a file</p>
              <input ref={fileRef} type="file" accept=".txt,.md,.docx,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="visually-hidden" id="file" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
              <button type="button" className="btn btn-secondary" onClick={() => fileRef.current?.click()} disabled={busy === "file"}>{busy === "file" ? "Reading\u2026" : "Choose .txt, .md or .docx"}</button>
            </div>
            <div className="alt alt-yt">
              <label className="label" htmlFor="yt">Or paste a YouTube link</label>
              <div className="row">
                <input id="yt" type="url" inputMode="url" value={ytUrl} onChange={(e) => setYtUrl(e.target.value)} placeholder={"https://www.youtube.com/watch?v=\u2026"} onKeyDown={(e) => { if (e.key === "Enter") getTranscript(); }} />
                <button type="button" className="btn btn-secondary" onClick={getTranscript} disabled={busy === "youtube"}>{busy === "youtube" ? "Getting\u2026" : "Get transcript"}</button>
              </div>
            </div>
          </div>
        </section>

        <section className="panel" aria-labelledby="step2">
          <h2 id="step2"><span className="step">2</span> Choose how to analyze</h2>
          <div className="engines" role="radiogroup" aria-label="Analysis engine">
            <button type="button" role="radio" aria-checked={engine === "local"} className={"engine" + (engine === "local" ? " on" : "")} onClick={() => setEngine("local")}>
              <strong>Quick Local Analysis</strong>
              <span>Instant and free. Reads language signals. No key needed.</span>
            </button>
            <button type="button" role="radio" aria-checked={engine === "ai"} className={"engine" + (engine === "ai" ? " on" : "")} onClick={() => setEngine("ai")}>
              <strong>AI Deep Coaching</strong>
              <span>{config?.serverAi ? "Ready: uses your class AI (" + (PROVIDER_NAMES[config.provider || ""] || config.provider) + ")." : "Needs an API key (from your instructor's site or your own)."}</span>
            </button>
          </div>
          {engine === "ai" && (
            <div className="ai-box">
              {config?.serverAi && config.passcodeRequired && (
                <div className="field">
                  <label htmlFor="pass" className="label">Class passcode</label>
                  <input id="pass" type="password" autoComplete="off" value={passcode} onChange={(e) => setPasscode(e.target.value)} placeholder="From your instructor" />
                </div>
              )}
              <details open={!config?.serverAi}>
                <summary>{config?.serverAi ? "Use my own API key instead (optional)" : "Use my own API key"}</summary>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="prov" className="label">Provider</label>
                    <select id="prov" value={ownProvider} onChange={(e) => setOwnProvider(e.target.value)}>
                      <option value="anthropic">Anthropic (Claude)</option>
                      <option value="openai">OpenAI</option>
                      <option value="xai">xAI (Grok)</option>
                    </select>
                  </div>
                  <div className="field grow">
                    <label htmlFor="key" className="label">API key</label>
                    <input id="key" type="password" autoComplete="off" value={ownKey} onChange={(e) => setOwnKey(e.target.value)} placeholder="Used for this request only; never saved" />
                  </div>
                </div>
              </details>
              {!aiReady && <p className="hint">Without a key, we&rsquo;ll show the Quick Local Analysis.</p>}
            </div>
          )}
          <button type="button" className="btn btn-primary" onClick={analyze} disabled={busy === "analyze"} data-testid="analyze">
            {busy === "analyze" ? "Coaching your talk\u2026" : "Analyze my talk"}
          </button>
          {status && <p className={"status status-" + status.kind} role={status.kind === "error" ? "alert" : "status"}>{status.text}</p>}
        </section>

        {a && result && (
          <section className="results" ref={resultsRef} aria-labelledby="step3">
            <div className="results-head">
              <h2 id="step3"><span className="step">3</span> Your Sparkline</h2>
              <p className={"engine-badge " + a.engine}>{a.engine === "local" ? "Quick Local Analysis (add an AI key for deep coaching)" : "AI Deep Coaching \u00B7 " + (PROVIDER_NAMES[a.provider || ""] || a.provider) + (a.model ? " \u00B7 " + a.model : "")}</p>
            </div>
            {a.notice && <p className="status status-error" role="alert">{a.notice}</p>}
            <p className="summary">{a.summary}</p>

            <div className="spark-card" ref={sparkRef}>
              <Sparkline beats={a.beats} selectedId={selected} onSelect={setSelected} svgRef={svgRef} title={result.title} />
              <div className="spark-actions">
                <p className="hint">Click any dot to see that beat in your script.</p>
                <div className="row">
                  <button type="button" className="btn btn-secondary" onClick={() => svgRef.current && downloadSvg(svgRef.current, fileBase + "-sparkline.svg")}>Download SVG</button>
                  <button type="button" className="btn btn-secondary" onClick={() => svgRef.current && downloadPng(svgRef.current, fileBase + "-sparkline.png").catch(() => setStatus({ kind: "error", text: "PNG export failed. Try Download SVG." }))}>Download PNG</button>
                </div>
              </div>
            </div>

            <div className="beat-layout">
              <aside className="beat-detail" aria-live="polite" data-testid="beat-detail">
                {sel ? (
                  <>
                    <p className="eyebrow">Beat {sel.id} of {a.beats.length}</p>
                    <p className={"mode-tag " + (sel.type === "what_could_be" ? "could" : "is")}>{sel.type === "what_could_be" ? "\u25B2 What Could Be" : "\u25BC What Is"}</p>
                    {sel.markers.map((m) => <p key={m} className={"marker-tag " + m}>{m === "star_moment" ? "\u2605 " : ""}{MARKER_LABELS[m]}</p>)}
                    <h3>{sel.label}</h3>
                    <p className="label">Why we placed it here</p>
                    <p>{sel.reason}</p>
                    <div className="nav-row">
                      <button type="button" className="btn btn-secondary" disabled={sel.id <= 1} onClick={() => setSelected(sel.id - 1)}>{"\u2190 Previous"}</button>
                      <button type="button" className="btn btn-secondary" disabled={sel.id >= a.beats.length} onClick={() => setSelected(sel.id + 1)}>{"Next \u2192"}</button>
                    </div>
                  </>
                ) : <p>Click a dot on the Sparkline.</p>}
              </aside>
              <div className="script-wrap">
                <p className="label">Your script <span className="legend"><span className="sw sw-is" /> What Is <span className="sw sw-could" /> What Could Be</span></p>
                <ScriptPanel script={result.script} beats={a.beats} selectedId={selected} onSelect={setSelected} />
              </div>
            </div>

            <h2 className="coach-title">Coaching</h2>
            <Critique analysis={a} onShow={showBeat} />
          </section>
        )}
      </main>

      <footer className="footer">
        <h2>Credits</h2>
        <p>The Sparkline (What Is vs. What Could Be), the S.T.A.R. moment (Something They&rsquo;ll Always Remember), the Big Idea, and the slide advice come from <strong>Nancy Duarte</strong> and her books <em>Resonate</em>, <em>slide:ology</em>, <em>DataStory</em>, and <em>Slidedocs</em> (Duarte, Inc.). Read them; this tool is only a practice aid.</p>
        <p>Sparkline Coach is an independent educational tool created by <strong>King Tuerto</strong>. It is not affiliated with or endorsed by Nancy Duarte or Duarte, Inc.</p>
        <p className="hint">Privacy: Quick Local Analysis runs entirely in your browser. AI Deep Coaching sends your script to the AI provider for that one request. Keys you type are never saved.</p>
      </footer>
    </div>
  );
}
