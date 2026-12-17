# Sparkline Coach

**See the shape of your talk.** Paste a script, upload a draft, or drop in a YouTube link, and Sparkline Coach will:

1. **Draw your Sparkline**: an interactive chart of how your talk moves between **What Is** (the current reality) and **What Could Be** (the better future), with markers for the **Call to Adventure**, your **★ S.T.A.R. moment** (Something They'll Always Remember), and the **New Bliss / Call to Action**. Click any point to jump to that passage and see why it was placed there. Export the chart as SVG or PNG.
2. **Coach you with Nancy Duarte's model**: a Big Idea check, a Sparkline contrast score, a S.T.A.R. moment review with tailored ideas, and prioritized revisions tied to specific passages.

![Sparkline Coach preview](docs/preview.png)

## Credits

- **Framework: Nancy Duarte.** The Sparkline (What Is vs. What Could Be), the S.T.A.R. moment, the Big Idea, and the slide advice come from Nancy Duarte and her books:
  - *Resonate: Present Visual Stories that Transform Audiences*
  - *slide:ology: The Art and Science of Creating Great Presentations*
  - *DataStory: Explain Data and Inspire Action Through Story*
  - *Slidedocs* (Duarte, Inc.)

  Read them. This tool is only a practice aid.
- **Tool: King Tuerto.** Sparkline Coach was created by King Tuerto.

Sparkline Coach is an **independent educational tool inspired by Nancy Duarte's work**. It is not affiliated with, sponsored by, or endorsed by Nancy Duarte or Duarte, Inc.

## Two ways to analyze

| Mode | Needs | What you get |
| --- | --- | --- |
| **Quick Local Analysis** | Nothing. Runs in the browser. | Beats, the Sparkline, a contrast score, a S.T.A.R. candidate, and structural feedback from language signals (rule-based, transparent). |
| **AI Deep Coaching** | An API key from Anthropic, OpenAI, or xAI, either on the server or pasted by the user | A careful read of every beat plus written coaching: a stronger Big Idea, S.T.A.R. ideas, and rewrite suggestions. |

If AI coaching fails or no key is set, the app automatically falls back to the Quick Local Analysis and says so.

## Run it locally

Requires Node.js 18.18+ (20+ recommended).

```bash
git clone https://github.com/King-Tuerto/duarte-sparkline.git
cd duarte-sparkline
npm install
cp .env.example .env.local   # optional: add an AI key
npm run dev                  # http://localhost:3000
```

Other commands:

```bash
npm test          # unit tests (Vitest): analyzer, JSON schema validation, YouTube parsing
npm run build     # production build
npm start         # serve the production build
npm run smoke     # end-to-end browser check (needs a running server and Chrome; see scripts/smoke.mjs)
```

## Environment variables

All are optional. Put them in `.env.local` (local) or in your Vercel project settings.

| Variable | Purpose |
| --- | --- |
| `ANTHROPIC_API_KEY` | Enables AI Deep Coaching with Claude. |
| `OPENAI_API_KEY` | Enables AI Deep Coaching with OpenAI. |
| `XAI_API_KEY` | Enables AI Deep Coaching with Grok (xAI). |
| `AI_PROVIDER` | `anthropic`, `openai`, or `xai`. Picks one when several keys are set. |
| `ANTHROPIC_MODEL` / `OPENAI_MODEL` / `XAI_MODEL` | Override the default model names (`claude-sonnet-4-5`, `gpt-4o-mini`, `grok-3-mini`). |
| `CLASS_PASSCODE` | If set, students must type this passcode to use the server's AI key. Share it in class so students don't need their own keys. |

Students can also paste their **own** API key in the app. It is sent with that single request and never stored on the server.

## Deploy to Vercel (one click)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FKing-Tuerto%2Fduarte-sparkline&project-name=duarte-sparkline&repository-name=duarte-sparkline)

1. Click the button and sign in to Vercel with GitHub.
2. After the first deploy, open **Project → Settings → Environment Variables** and add one AI key (for example `ANTHROPIC_API_KEY`) plus a `CLASS_PASSCODE`.
3. Redeploy. Share the URL and the passcode with your class.

The YouTube feature runs on the server (`/api/youtube`). YouTube sometimes blocks automated caption requests from cloud servers. When that happens, the app asks the student to paste the transcript (YouTube: **…More → Show transcript**).

## Using it in class

- Ask students to paste their draft, run the **Quick Local Analysis**, and turn in the exported Sparkline PNG with one revision they made.
- Use the three built-in samples to teach the model. The **flat status update** sample scores low on purpose and shows what slide-reading looks like.
- The contrast score is a conversation starter, not a grade. The local analyzer reads words, not meaning.

## How it works

```
app/
  page.tsx                 UI entry
  api/analyze/route.ts     AI Deep Coaching (Anthropic / OpenAI / xAI), passcode gate, local fallback
  api/youtube/route.ts     YouTube link → transcript
  api/extract/route.ts     .docx → text (via mammoth)
  api/config/route.ts      tells the UI whether a server AI key / passcode is set
components/                App, Sparkline (SVG), ScriptPanel, Critique
lib/
  segment.ts               splits a talk into beats (keeps exact character offsets)
  heuristic.ts             Quick Local Analysis
  schema.ts                zod schema for the AI's JSON + merge with beats
  prompt.ts                AI prompt and JSON schema
  providers.ts             provider calls (plain fetch, no SDKs)
  youtube.ts               URL parsing and caption download
  samples.ts               original sample talks
tests/                     Vitest unit tests
```

The talk is split into numbered beats on our side, so the AI classifies beats by number. This keeps highlighting exact, and any beat the AI skips falls back to the local reading.

## Privacy

- Quick Local Analysis runs entirely in the browser.
- AI Deep Coaching sends the script to the chosen AI provider for that one request. Nothing is stored by this app.
- API keys typed into the app are never saved or logged.

## License

MIT © King Tuerto. "Resonate", "slide:ology", "DataStory", and "Slidedocs" are works of Nancy Duarte / Duarte, Inc. and are referenced here for attribution only.
