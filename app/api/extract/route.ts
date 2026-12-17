import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Turns an uploaded .docx into plain text (plain .txt/.md files are read in the browser). */
export async function POST(req: Request) {
  let file: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get("file");
    file = f instanceof File ? f : null;
  } catch { /* fall through */ }
  if (!file) return NextResponse.json({ error: "No file received." }, { status: 400 });
  if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "That file is over 5 MB. Paste the text instead." }, { status: 413 });
  const name = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  if (name.endsWith(".docx")) {
    try {
      const mammoth = await import("mammoth");
      const out = await mammoth.extractRawText({ buffer: buf });
      return NextResponse.json({ text: out.value.replace(/\n{3,}/g, "\n\n").trim() });
    } catch {
      return NextResponse.json({ error: "We couldn't read that Word file. Try saving it as .txt, or paste the text." }, { status: 422 });
    }
  }
  if (name.endsWith(".txt") || name.endsWith(".md")) return NextResponse.json({ text: buf.toString("utf8") });
  return NextResponse.json({ error: "Please upload a .txt, .md, or .docx file." }, { status: 415 });
}
