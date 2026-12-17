import { describe, expect, it } from "vitest";
import { fetchTranscript, parseTranscriptXml, parseYouTubeId, tidyTranscript, TranscriptError } from "../lib/youtube";

describe("parseYouTubeId", () => {
  const id = "dQw4w9WgXcQ";
  it.each([
    ["https://www.youtube.com/watch?v=" + id, id],
    ["https://youtube.com/watch?v=" + id + "&t=42s&list=abc", id],
    ["https://m.youtube.com/watch?v=" + id, id],
    ["https://youtu.be/" + id + "?si=xyz", id],
    ["youtu.be/" + id, id],
    ["https://www.youtube.com/shorts/" + id, id],
    ["https://www.youtube.com/embed/" + id, id],
    ["https://www.youtube.com/live/" + id + "?feature=share", id],
    ["https://www.youtube-nocookie.com/embed/" + id, id],
    [id, id],
  ])("parses %s", (input, expected) => {
    expect(parseYouTubeId(input)).toBe(expected);
  });
  it.each(["", "hello", "https://vimeo.com/12345", "https://www.youtube.com/watch?v=short", "https://evil.com/watch?v=" + id])("rejects %s", (input) => {
    expect(parseYouTubeId(input)).toBeNull();
  });
});

describe("transcript parsing", () => {
  it("reads classic caption XML and decodes double-escaped entities", () => {
    const xml = '<?xml version="1.0"?><transcript><text start="0" dur="2">It&amp;#39;s a &quot;test&quot;</text><text start="2" dur="2">line two &amp;amp; more</text></transcript>';
    expect(parseTranscriptXml(xml)).toEqual(["It's a \"test\"", "line two & more"]);
  });
  it("reads srv3 caption XML", () => {
    const xml = '<timedtext><body><p t="0" d="1"><s>Hello</s><s> world</s></p><p t="1" d="1">again</p></body></timedtext>';
    expect(parseTranscriptXml(xml)).toEqual(["Hello world", "again"]);
  });
  it("tidies lines into paragraphs and drops [Music]", () => {
    const lines = Array.from({ length: 60 }, (_, i) => "This is sentence number " + i + ".");
    const t = tidyTranscript(["[Music]", ...lines]);
    expect(t).not.toMatch(/Music/);
    expect(t.split("\n\n").length).toBeGreaterThan(1);
  });
  it("gives a friendly error when a video has no captions", async () => {
    const fake = async (url: string) => url.includes("youtubei")
      ? new Response(JSON.stringify({ playabilityStatus: { status: "OK" }, videoDetails: { title: "T" } }), { status: 200 })
      : new Response("<html><title>T - YouTube</title></html>", { status: 200 });
    await expect(fetchTranscript("dQw4w9WgXcQ", fake)).rejects.toBeInstanceOf(TranscriptError);
    await expect(fetchTranscript("dQw4w9WgXcQ", fake)).rejects.toThrow(/paste the transcript/i);
  });
  it("downloads and tidies captions when a track exists", async () => {
    const fake = async (url: string) => url.includes("youtubei")
      ? new Response(JSON.stringify({ playabilityStatus: { status: "OK" }, videoDetails: { title: "My Talk" }, captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ baseUrl: "https://www.youtube.com/api/timedtext?v=x&lang=en", languageCode: "en" }] } } }), { status: 200 })
      : new Response('<transcript><text start="0" dur="1">Hello class.</text></transcript>', { status: 200 });
    const r = await fetchTranscript("dQw4w9WgXcQ", fake);
    expect(r.title).toBe("My Talk");
    expect(r.transcript).toBe("Hello class.");
  });
});
