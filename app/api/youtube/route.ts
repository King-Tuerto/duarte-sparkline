import { NextResponse } from "next/server";
import { fetchTranscript, parseYouTubeId, TranscriptError } from "../../../lib/youtube";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: Request) {
  const url = new URL(req.url).searchParams.get("url") || "";
  const id = parseYouTubeId(url);
  if (!id) return NextResponse.json({ error: "That doesn't look like a YouTube link. Try something like https://www.youtube.com/watch?v=\u2026", code: "bad_url" }, { status: 400 });
  try {
    return NextResponse.json(await fetchTranscript(id));
  } catch (e) {
    if (e instanceof TranscriptError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.code === "not_found" ? 404 : 422 });
    return NextResponse.json({ error: "Something went wrong getting that transcript. Please paste it instead.", code: "network" }, { status: 502 });
  }
}
