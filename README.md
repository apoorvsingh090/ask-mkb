# Ask Mann Ki Baat

**An AI agent grounded in every word of the Mann Ki Baat broadcasts — in both scripts.**

139 episodes catalogued · 104 transcribed (102 Hindi, 2 English) · 71.5 hours of broadcasts · 361,153 words · 4,773 retrievable passages · 129 episodes linked to their official broadcast audio — every answer cited, every citation deep-linked to the exact second it was said, and every audio link pointing at the official PMOnRadio archive.

[![CI](https://img.shields.io/badge/CI-github--actions-2088ff?logo=githubactions&logoColor=white)](.github/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-333)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)](https://nextjs.org)
[![Zero-key mode](https://img.shields.io/badge/works%20without%20an%20API%20key-yes-3fb950)](#configuring-the-brain)

> मन की बात — the complete archive, in the script it was spoken in.

| Ask | Library | Insights |
| --- | --- | --- |
| ![Ask — cited answers in the broadcast's voice](docs/screenshot-chat.png) | ![The complete archive](docs/screenshot-library.png) | ![The corpus, quantified](docs/screenshot-insights.png) |

This is a retrieval-grounded question-answering agent built on the complete
Mann Ki Baat archive — the monthly radio address broadcast on All India Radio
since October 2014. You ask a question in **Hindi or English**, it retrieves
the passages where the topic is actually addressed, and a language model
answers **in the documented register of the broadcasts**: warm direct address,
story first, meaning second — always with receipts. Every claim carries a
`[1]`-style citation; click it and you're listening to that exact moment.
Episodes YouTube never captioned link to their **official broadcast audio**
instead, so nothing in the archive is a dead end.

```
"स्वच्छता पर क्या कहा गया है?"
        │
        ▼
┌─────────────────────────────────────────────────────────────────┐
│  BM25 retrieval over 4,773 passages                             │
│  Devanagari tokenizer + Latin tokenizer + theme bridge          │
│  ("cleanliness" ⟷ स्वच्छता, "exam" ⟷ परीक्षा, both directions) │
└─────────────────────────────────────────────────────────────────┘
        │ top 8 passages + persona prompt
        ▼
┌─────────────────────────────────────────────────────────────────┐
│  LLM answers in the language of the question — story first,     │
│  numbers bolded, citations inline, an invitation to close       │
└─────────────────────────────────────────────────────────────────┘
        │
        ▼
  मेरे प्यारे देशवासियों! … [1][3]
```

## What's inside

| | |
| --- | --- |
| **Ask** (`/`) | Streaming chat agent in the broadcast's voice. Two modes: **Full Address** (the warmth) and **Plain Brief** (same grounding, zero persona). Answers in the language of your question. Follow-ups keep retrieval context. |
| **Library** (`/library`) | The complete archive — every episode, year filters, full timestamped transcripts in Devanagari. Every timestamp links to that moment on YouTube; every episode links to its official broadcast audio on PMOnRadio. |
| **Grep the corpus** | BM25 full-text search across every passage ever spoken — Hindi and English both indexed, cross-script theme bridging included. |
| **Insights** (`/insights`) | The archive, quantified — theme frequencies counted in both scripts, broadcast cadence month by month since October 2014, episodes per year. All computed live at render. |
| **Method** (`/method`) | How the thing works, explained honestly — including exactly which episodes have no captions and why. |
| **The pipeline** (`pipeline/`) | Five Python scripts that join two official sources into the corpus. Point them at a different playlist and rebuild around something else. |

## Quickstart

```bash
git clone https://github.com/apoorvsingh090/ask-mkb.git
cd ask-mkb
npm install
npm run dev          # http://localhost:3000
```

That's it. **No API key required to start** — with no LLM configured the chat
degrades to retrieval-only mode: it still finds the right passages and still
cites them, it just tells you plainly that it can't synthesize prose. The
Library, Grep, Insights and transcript pages are fully functional with zero
keys and zero external services.

To get the full conversational agent, configure one LLM provider (below).

## Configuring the brain

Copy `.env.example` to `.env.local` (or export the vars — they're read at
request time, so a running Docker image can be reconfigured without a rebuild).

| Variable | Values | What it does |
| --- | --- | --- |
| `LLM_PROVIDER` | `openai` \| `anthropic` \| `zai` \| `none` \| *(empty = auto)* | Picks the provider. Auto-detect order: `OPENAI_API_KEY` → `ANTHROPIC_API_KEY` → optional SDK → retrieval-only. |
| `OPENAI_API_KEY` | key | Enables the OpenAI-compatible path. |
| `OPENAI_BASE_URL` | URL | Point it at any OpenAI-compatible endpoint. |
| `LLM_MODEL` | model name | Defaults: `gpt-4o-mini` / `claude-sonnet-4-5`; on OpenRouter, a free model (`nvidia/nemotron-3.5-lightning:free`). Hindi answers need solid Devanagari — gpt-4o / claude-sonnet / glm-4.7 all qualify. |
| `OPENROUTER_API_KEY` | key | Alias for `OPENAI_API_KEY` when the base URL is OpenRouter. |
| `ANTHROPIC_API_KEY` | key | Enables the Anthropic path. |
| `LLM_MAX_TOKENS` | number | Output cap per answer (default 700, clamped 128–2000). |
| `LLM_FALLBACK_MODELS` | list / `none` | Models tried when the primary errors before producing output (default on OpenRouter: another `:free` model, then the `openrouter/free` auto-router); if all fail, chat degrades to the cited retrieval-only answer. |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS` | numbers | `/api/chat` per-IP limit (defaults 20 per 60,000 ms). |

Because the OpenAI path is just a documented HTTP endpoint, every major
provider works out of the box:

```bash
# OpenAI
LLM_PROVIDER=openai OPENAI_API_KEY=sk-… npm run dev

# GLM (Z.ai)
LLM_PROVIDER=openai OPENAI_BASE_URL=https://open.bigmodel.cn/api/paas/v4 \
  OPENAI_API_KEY=… LLM_MODEL=glm-4.7 npm run dev

# DeepSeek
LLM_PROVIDER=openai OPENAI_BASE_URL=https://api.deepseek.com/v1 \
  OPENAI_API_KEY=… LLM_MODEL=deepseek-chat npm run dev

# OpenRouter (any model on earth)
LLM_PROVIDER=openai OPENAI_BASE_URL=https://openrouter.ai/api/v1 \
  OPENAI_API_KEY=sk-or-… LLM_MODEL=anthropic/claude-sonnet-4.5 npm run dev

# OpenRouter FREE tier — $0, no model needed (defaults to a current :free model)
LLM_PROVIDER=openai OPENAI_BASE_URL=https://openrouter.ai/api/v1 \
  OPENAI_API_KEY=sk-or-… npm run dev

# A local model — no cloud, no key
ollama serve   # then:
LLM_PROVIDER=openai OPENAI_BASE_URL=http://localhost:11434/v1 \
  OPENAI_API_KEY=ollama LLM_MODEL=qwen2.5:14b npm run dev

# Anthropic
LLM_PROVIDER=anthropic ANTHROPIC_API_KEY=sk-ant-… npm run dev
```

## Deploy it free for everyone (Vercel + OpenRouter free tier)

Total cost: **$0/month** on Vercel Hobby + OpenRouter free models.

1. **Get a free OpenRouter key** at [openrouter.ai/keys](https://openrouter.ai/keys).
2. **Push this repo to GitHub** (never commit `.env.local` — it's gitignored).
3. **Import it in Vercel**: [vercel.com/new](https://vercel.com/new) → Import GitHub repo.
   Framework preset auto-detects Next.js; `vercel.json` already caps the chat
   function at 60s. No build settings to touch.
4. **Set environment variables** (Project → Settings → Environment Variables):

   | Variable | Value |
   | --- | --- |
   | `LLM_PROVIDER` | `openai` |
   | `OPENAI_BASE_URL` | `https://openrouter.ai/api/v1` |
   | `OPENAI_API_KEY` | your `sk-or-…` key |
   | `LLM_MODEL` | *(leave empty)* — defaults to a current free model (`nvidia/nemotron-3.5-lightning:free`; see `OPENROUTER_DEFAULT_FREE_MODEL` in `src/lib/llm.ts`) |

   Optional: `OPENROUTER_HTTP_REFERER` = your domain, `LLM_MAX_TOKENS=700`.
5. **Deploy**, then test at your `*.vercel.app` URL in a private window.

Free-model notes: whichever `:free` model you pick, OpenRouter may return
`429`s — upstream providers rate-limit popular free models, and OpenRouter
also applies per-key caps to free-tier usage (higher once the account holds
purchased credits; free models still cost $0/token — see current limits in
your OpenRouter settings). The app tries fallback free models and then
degrades to retrieval-only answers instead of erroring, and the
`/api/stats` endpoint shows which model is configured. Swap `LLM_MODEL`
anytime (e.g. `openrouter/free` for the auto-router, or any current
`:free` model with solid Devanagari) and redeploy.

**Public-deployment guards are built in** (`src/lib/rateLimit.ts`):
`/api/chat` is rate-limited per IP (`RATE_LIMIT_MAX` per
`RATE_LIMIT_WINDOW_MS`, default 20/min), messages are capped at 2,000 chars
(8,000 total), and output is capped by `LLM_MAX_TOKENS` (default 700).
On serverless the limiter is per-instance — good against naive abuse; add
Upstash Redis if you need strict global limits. Also consider a spend/usage
cap on your OpenRouter key settings, and keep the unofficial-not-affiliated
disclaimer (already in the footer) intact.

Prefer a VPS instead? `docker compose up -d --build` runs the same image;
put it behind any reverse proxy with HTTPS.

## How the bilingual retrieval works

The broadcasts are in Hindi; YouTube captions them in Devanagari; a handful of
episodes (the 2015 episode with President Obama, the newest broadcasts) carry
English tracks instead. Users ask in either language. So the engine is
bilingual by construction:

1. **Two tokenizers, one index** — a Devanagari tokenizer (NFC + nukta
   folding, Hindi stopword list) and a Latin tokenizer (light stemming,
   English stopwords), both feeding the same BM25 index.
2. **The theme bridge** — ~110 recurring Mann Ki Baat themes mapped across
   scripts and applied *symmetrically to documents and queries*: a passage
   containing स्वच्छता also indexes "cleanliness", and a query for
   "cleanliness" also searches for स्वच्छता. "Exam" finds परीक्षा, "farmer"
   finds किसान, "startup" finds स्टार्टअप — and every pair works in reverse.
3. **Chunking** — transcripts are cleaned (rolling-caption duplicates removed)
   and segmented into ~50-second passages with 12s overlap, each carrying its
   episode index and start time. That's what makes every citation resolve to a
   YouTube deep-link.
4. **Conversation-aware retrieval** — follow-ups fold the previous turns into
   the query, in either script.

The tradeoffs are deliberate: BM25 is auditable, deterministic, instant and
free; the whole engine is ~400 lines of TypeScript answering in
single-digit milliseconds. If you want to experiment, `src/lib/corpus.ts` is
the entire engine — swap in vectors and the rest of the app won't notice.

## How the persona works

The system prompt (`src/lib/mkb.ts`) is engineered from the broadcast
register itself:

- The **measured recurring moves** (see the Insights page): the greeting, the
  letters device, the festival and season references, the closing invitation.
- The **documented structure**: story first, meaning second; numbers bolded;
  a single-line close.
- **Language matching**: a Hindi question gets a Hindi answer, an English
  question an English answer, Hinglish gets English with natural Hindi
  phrases.
- **Hard rules**: every claim traced to a numbered passage; never invent
  names, towns, numbers or anecdotes (if a citizen's story isn't in the
  passages, it doesn't exist); say plainly when something is outside the
  archive; stay in the civic and cultural register of the broadcasts.

The **Plain Brief** toggle swaps the voice block for a neutral digest while
keeping every grounding rule identical.

## The data pipeline — two sources, one corpus

The archive ships with the repo, fully harvested (December 2026). It is the
join of two sources, neither sufficient alone:

- **[The official playlist](https://www.youtube.com/playlist?list=PLBG6UuYpOcTvg9ALz7cJelclMi1oc7TQp)** — captions and titles, unreliable dates
- **[PMOnRadio](https://pmonradio.nic.in/archives.html)** — authoritative broadcast dates and official audio, no text

To refresh or extend it:

```bash
pip install -r pipeline/requirements.txt
python pipeline/fetch_playlist.py       # enumerate the playlist
python pipeline/fetch_pmonradio.py      # official archive + audio URLs
python pipeline/fetch_transcripts.py    # every caption track (resumable)
python pipeline/build_corpus.py         # join + chunk + index
python pipeline/extract_quotes.py       # verbatim ticker quotes
```

See [`pipeline/README.md`](pipeline/README.md) for the join algorithm, schemas
and the NoteGPT fallback for hosts YouTube blocks. The build is deterministic
— running `build_corpus.py` on the shipped transcripts reproduces
`src/data/corpus.json` byte-for-byte.

## Repository layout

```
├── src/
│   ├── app/                    # pages: chat, library, insights, method
│   │   └── api/                # /chat (SSE) · /search · /stats · /transcript
│   ├── components/             # Chat, Sources, LibraryBrowser, GrepPanel…
│   ├── data/                   # corpus.json + quotes.json (generated, committed)
│   └── lib/                    # corpus.ts (bilingual BM25) · mkb.ts (persona) · llm.ts
├── pipeline/                   # Python harvest pipeline (5 scripts)
├── data/                       # raw harvest: playlist dump + 139 transcripts + PMOnRadio archive
├── docs/                       # screenshots
├── tests/                      # vitest: bilingual retrieval + persona contract
├── public/fonts/               # Inter, Anton, JetBrains Mono, Noto Sans Devanagari (SIL OFL)
├── Dockerfile                  # multi-stage, standalone output
└── .github/workflows/ci.yml    # typecheck + tests + build + pipeline smoke
```

## Development

```bash
npm test          # vitest — bilingual retrieval + persona contract (offline, no keys)
npm run dev       # dev server on :3000
npm run build     # production build (also typechecks)
npm start         # serve the production build
docker compose up --build   # containerized, configured via environment
```

## Data provenance, fairly stated

- The transcripts are **auto-generated captions of publicly available
  broadcasts** from the [official
  playlist](https://www.youtube.com/playlist?list=PLBG6UuYpOcTvg9ALz7cJelclMi1oc7TQp)
  of the Narendra Modi channel, harvested with the polite, resumable pipeline
  in `pipeline/`. They are committed so the project runs out of the box.
- The audio links point to the **official PMOnRadio / NIC webcast archive**,
  scraped per episode. The join between episodes and official broadcasts is
  data-driven and provenance-tagged (`exact` / `derived` / `month` / none) —
  dates are never invented; see `pipeline/README.md`.
- Known gaps, stated plainly: **35 of 139 episodes have no YouTube captions**
  (concentrated in the 2017–2019 uploads) — they are listed with their
  official audio instead of a transcript. **Broadcast 139 was never uploaded**
  to the source playlist. The PMOnRadio archive lags the newest broadcasts,
  so the 2026-era episodes carry the era label `after 2025` rather than a
  fabricated year.
- This is an **unofficial research tool** — not affiliated with, run by, or
  endorsed by the Prime Minister's Office or the Government of India. The
  transcripts are the real broadcast captions; the chat answers are a model's
  best reconstruction of how the address would respond, grounded in those
  words.
- Auto-captions mangle the occasional word. The Library shows them verbatim
  on purpose; the agent is instructed to read through obvious errors, not
  repeat them.
- **Takedown**: if you are the content owner and want anything removed, open
  an issue and it will be handled immediately.

## License

Code is [MIT](LICENSE). Fonts are [SIL OFL 1.1](public/fonts/OFL-LICENSE.md).
Transcript and audio content belongs to its creator — see provenance above.
