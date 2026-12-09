# Contributing

Issues and PRs are welcome — this is an unofficial research tool, and the bar
is: be useful, be honest, keep the receipts.

## Ground rules

- **Retrieval stays auditable.** If you change the search engine, the corpus
  schema, or the persona prompt, the tests in `tests/` are the contract —
  extend them before you change behavior.
- **Bilingual stays first-class.** The corpus is mostly Devanagari. Any
  tokenizer or bridge change must keep both scripts searching (see
  `tests/search.test.ts`) — an English-only regression is a regression.
- **No fabricated data.** Never hand-edit `src/data/corpus.json` or
  `src/data/quotes.json`. Regenerate them with the pipeline, from real
  transcripts. The join must never invent a date — no evidence, no date.
- **Keep the zero-key path green.** The app must build, test and run with no
  API keys configured. CI enforces this; don't break it.
- **Be polite to the sources.** Pipeline changes must keep the sequential,
  backoff-friendly, resumable fetch pattern. No parallelism, no delay-removal.

## Workflow

```bash
npm install
npm test            # must pass
npm run build       # must pass
python pipeline/build_corpus.py   # if you touched data or pipeline code
git diff --exit-code src/data/corpus.json   # rebuilds must be deterministic
```

## Adding an LLM provider

`src/lib/llm.ts` is a thin layer: implement an async generator of string
deltas, wire it into `createLlmStream`, add the env vars to `.env.example`
and the README table. No SDKs — plain `fetch` against documented HTTP APIs
only, so the repo never develops a hard dependency.
