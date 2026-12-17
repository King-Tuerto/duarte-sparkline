export function parseYouTubeId(input: string): string | null {
  const s = (input || "").trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.split("/")[1] || null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(embed|shorts|live|v)\/([^/?#]+)/);
      if (m) id = m[2];
    }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

export function decodeEntities(s: string): string {
  const once = (t: string) => t
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
  return once(once(s));
}

/** Caption XML (classic <text> or srv3 <p>) to plain lines. */
export function parseTranscriptXml(xml: string): string[] {
  const out: string[] = [];
  const re = /<(text|p)\b[^>]*>([\s\S]*?)<\/\1>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const line = decodeEntities(m[2].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
    if (line) out.push(line);
  }
  return out;
}

export function parseTranscriptJson3(json: { events?: { segs?: { utf8?: string }[] }[] }): string[] {
  return (json.events || []).map((e) => (e.segs || []).map((s) => s.utf8 || "").join("").replace(/\s+/g, " ").trim()).filter(Boolean);
}

/** Join caption lines into readable paragraphs (helps beat segmentation). */
export function tidyTranscript(lines: string[]): string {
  const text = lines.join(" ").replace(/\[(music|applause|laughter)\]/gi, " ").replace(/\s+/g, " ").trim();
  const words = text.split(" ");
  const paras: string[] = [];
  let cur: string[] = [];
  for (const w of words) {
    cur.push(w);
    if ((cur.length >= 70 && /[.!?]["')]?$/.test(w)) || cur.length >= 130) { paras.push(cur.join(" ")); cur = []; }
  }
  if (cur.length) paras.push(cur.join(" "));
  return paras.join("\n\n");
}

export class TranscriptError extends Error {
  constructor(message: string, public code: "bad_url" | "no_captions" | "blocked" | "not_found" | "network") { super(message); }
}

interface Track { baseUrl: string; languageCode?: string; kind?: string; name?: { simpleText?: string; runs?: { text: string }[] } }

function pickTrack(tracks: Track[]): Track | undefined {
  const en = (t: Track) => (t.languageCode || "").toLowerCase().startsWith("en");
  return tracks.find((t) => en(t) && t.kind !== "asr") || tracks.find((t) => en(t)) || tracks.find((t) => t.kind !== "asr") || tracks[0];
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

async function tracksFromInnertube(id: string, f: FetchLike): Promise<{ tracks: Track[]; title: string; status: string }> {
  const res = await f("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip", "accept-language": "en-US,en;q=0.9" },
    body: JSON.stringify({ context: { client: { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 34, hl: "en", gl: "US" } }, videoId: id }),
  });
  if (!res.ok) return { tracks: [], title: "", status: "HTTP_" + res.status };
  const j = await res.json();
  const tracks: Track[] = (j && j.captions && j.captions.playerCaptionsTracklistRenderer && j.captions.playerCaptionsTracklistRenderer.captionTracks) || [];
  return { tracks, title: (j && j.videoDetails && j.videoDetails.title) || "", status: (j && j.playabilityStatus && j.playabilityStatus.status) || "UNKNOWN" };
}

async function tracksFromWatchPage(id: string, f: FetchLike): Promise<{ tracks: Track[]; title: string }> {
  const res = await f("https://www.youtube.com/watch?v=" + id + "&hl=en", { headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.9" } });
  if (!res.ok) return { tracks: [], title: "" };
  const html = await res.text();
  const t = html.match(/<title>([^<]*)<\/title>/);
  const title = t ? decodeEntities(t[1]).replace(/ - YouTube$/, "") : "";
  const m = html.match(/"captionTracks":(\[[\s\S]*?\])\s*,\s*"(?:audioTracks|translationLanguages)"/);
  if (!m) return { tracks: [], title };
  try { return { tracks: JSON.parse(m[1]), title }; } catch { return { tracks: [], title }; }
}

export async function fetchTranscript(id: string, f: FetchLike = fetch): Promise<{ videoId: string; title: string; language: string; transcript: string }> {
  let tracks: Track[] = [];
  let title = "";
  let status = "";
  try {
    const a = await tracksFromInnertube(id, f);
    tracks = a.tracks; title = a.title; status = a.status;
    if (!tracks.length) {
      const b = await tracksFromWatchPage(id, f);
      tracks = b.tracks; title = title || b.title;
    }
  } catch {
    throw new TranscriptError("We couldn't reach YouTube right now. Please paste the transcript instead.", "network");
  }
  if (!tracks.length) {
    if (status === "ERROR") throw new TranscriptError("That video wasn't found. Check the link, or paste the transcript instead.", "not_found");
    if (status === "LOGIN_REQUIRED" || status.startsWith("HTTP_")) throw new TranscriptError("YouTube blocked our automatic transcript request for this video. Open the video on YouTube, choose \u2026More \u2192 Show transcript, copy it, and paste it here.", "blocked");
    throw new TranscriptError("This video has no captions we can read. Paste the transcript or your script instead (on YouTube: \u2026More \u2192 Show transcript).", "no_captions");
  }
  const track = pickTrack(tracks)!;
  let lines: string[] = [];
  try {
    const url = track.baseUrl.replace(/&fmt=[^&]*/, "");
    const res = await f(url, { headers: { "user-agent": UA } });
    const body = res.ok ? await res.text() : "";
    lines = parseTranscriptXml(body);
    if (!lines.length && body.trim().startsWith("{")) lines = parseTranscriptJson3(JSON.parse(body));
  } catch {
    throw new TranscriptError("We couldn't download the captions. Please paste the transcript instead.", "network");
  }
  if (!lines.length) throw new TranscriptError("YouTube didn't return the captions for this video (it sometimes blocks automated requests). Please paste the transcript instead.", "blocked");
  return { videoId: id, title, language: track.languageCode || "", transcript: tidyTranscript(lines) };
}
