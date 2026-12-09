"use client";

import { useState } from "react";

interface SearchHit {
  videoId: string;
  episode: number | null;
  title: string;
  era: string;
  date: string | null;
  t0: number;
  t1: number;
  text: string;
  score: number;
  url: string;
}

const PRESETS = [
  "परीक्षा",
  "स्वच्छता",
  "किसान",
  "जल संरक्षण",
  "exam stress",
  "cleanliness",
  "startup",
  "महिला",
];

function fmtTime(sec: number): string {
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}:${String(m % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

function Highlighted({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return <>{text}</>;
  const esc = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).filter((t) => t.length > 1);
  if (!esc.length) return <>{text}</>;
  const re = new RegExp(`(${esc.join("|")})`, "gi");
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) =>
        re.test(p) && i % 2 === 1 ? (
          <mark key={i} className="bg-[#ff993333] text-[#ffc38c] rounded px-0.5">
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        )
      )}
    </>
  );
}

export default function GrepPanel() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(query?: string) {
    const needle = (query ?? q).trim();
    if (!needle) return;
    if (query) setQ(query);
    setBusy(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(needle)}&limit=14`);
      const data = await res.json();
      setHits(data.hits || []);
    } finally {
      setBusy(false);
    }
  }

  const terms = q
    .split(/\s+/)
    .filter((t) => t.length > 1)
    .concat(/[\u0900-\u097F]/.test(q) ? [] : []);

  return (
    <div>
      <div className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && run()}
          placeholder={`grep the corpus — हिंदी या अंग्रेज़ी, दोनों चलेंगे…`}
          className="flex-1 rounded-lg border border-[#33353a] bg-[#131315] px-3.5 py-2.5 text-[13.5px] text-[#e9e7e2] placeholder:text-[#5c5b58] outline-none focus:border-[#ff9933] transition-colors deva"
        />
        <button
          onClick={() => run()}
          disabled={busy || !q.trim()}
          className="display text-[14px] tracking-wider px-4 rounded-lg bg-[#ff9933] text-[#1a1206] hover:bg-[#ffb266] disabled:opacity-30 transition-colors"
        >
          GREP
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5 mt-3">
        {PRESETS.map((p) => (
          <button
            key={p}
            onClick={() => run(p)}
            className={`mono text-[10px] px-2.5 py-1.5 rounded-md border border-[#26272b] text-[#9b9a95] hover:text-white hover:border-[#4a4c52] transition-colors ${
              /[\u0900-\u097F]/.test(p) ? "deva" : ""
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      {busy && (
        <div className="mono text-[11px] text-[#6b6a66] mt-6 caret">scanning the archive…</div>
      )}

      {hits && !busy && (
        <div className="mt-6 space-y-2">
          <div className="mono text-[10px] tracking-[0.16em] text-[#6b6a66]">
            {hits.length} PASSAGE{hits.length === 1 ? "" : "S"} FOUND
            {hits.length === 0 && " — NOT IN THE ARCHIVE"}
          </div>
          {hits.map((h, i) => (
            <a
              key={i}
              href={h.url}
              target="_blank"
              rel="noreferrer"
              className="block rounded-lg border border-[#26272b] bg-[#0e0e10] px-4 py-3 card-hover"
            >
              <div className="flex items-baseline justify-between gap-3 mb-1.5">
                <span className="mono text-[9px] tracking-[0.14em] text-[#ff9933] truncate">
                  {h.era} · {h.title.toUpperCase()}
                </span>
                <span className="mono text-[10px] text-[#6b6a66] shrink-0">
                  @{fmtTime(h.t0)} ↗
                </span>
              </div>
              <p className="text-[13.5px] leading-[1.9] text-[#b8b6b1] deva">
                <Highlighted text={h.text.slice(0, 340)} terms={terms} />
                {h.text.length > 340 ? "…" : ""}
              </p>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
