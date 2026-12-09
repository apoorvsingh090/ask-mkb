"use client";

import { useEffect, useState } from "react";

export interface Source {
  n: number;
  videoId: string;
  title: string;
  t0: number;
  text: string;
  url: string;
  audioUrl?: string | null;
}

function fmtTime(sec: number): string {
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}:${String(m % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export function SourceCard({ s, id }: { s: Source; id?: string }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div
      id={id}
      className="rounded-lg border border-[#26272b] bg-[#131315] overflow-hidden card-hover"
    >
      <a
        href={s.url}
        target="_blank"
        rel="noreferrer"
        className="flex items-start gap-3 p-3"
      >
        <span className="mono text-[11px] font-semibold text-[#ffc38c] bg-[#ff993318] border border-[#ff993359] rounded px-1.5 py-0.5 mt-0.5 shrink-0">
          {s.n}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12.5px] font-medium text-[#e9e7e2] leading-snug line-clamp-2">
            {s.title}
          </span>
          <span className="mono text-[10.5px] text-[#6b6a66] mt-1 block">
            @ {fmtTime(s.t0)} · यूट्यूब पर देखें ↗
          </span>
        </span>
      </a>
      <div className="flex items-center gap-3 px-3 pb-2.5">
        <button
          onClick={() => setExpanded((e) => !e)}
          className="text-[10.5px] mono text-[#6b6a66] hover:text-[#9b9a95] transition-colors text-left"
        >
          {expanded ? "▾ hide passage" : "▸ show what was said"}
        </button>
        {s.audioUrl && (
          <a
            href={s.audioUrl}
            target="_blank"
            rel="noreferrer"
            className="mono text-[10px] text-[#7fc98a] hover:text-[#3fb950] transition-colors ml-auto whitespace-nowrap"
            title="Official broadcast audio on PMOnRadio"
          >
            ♪ आधिकारिक ऑडियो
          </a>
        )}
      </div>
      {expanded && (
        <div className="px-3 pb-3 -mt-1">
          <p className="text-[12.5px] leading-[1.9] text-[#9b9a95] border-l-2 border-[#ff9933] pl-3 deva">
            {s.text.slice(0, 480)}
            {s.text.length > 480 ? "…" : ""}
          </p>
        </div>
      )}
    </div>
  );
}

export function SourcesPanel({
  sources,
  title = "Sources consulted — straight from the broadcasts",
  prefixId = "src",
}: {
  sources: Source[];
  title?: string;
  prefixId?: string;
}) {
  if (!sources.length) return null;
  return (
    <div className="mt-5 pt-4 border-t border-[#1e1f22]">
      <div className="mono text-[10px] tracking-[0.18em] text-[#6b6a66] mb-2.5">
        {title} · {sources.length} PASSAGE{sources.length > 1 ? "S" : ""}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {sources.map((s) => (
          <SourceCard key={`${prefixId}-${s.n}`} s={s} id={`${prefixId}-${s.n}`} />
        ))}
      </div>
    </div>
  );
}

export function scrollToSource(n: number, prefixId: string) {
  const el = document.getElementById(`${prefixId}-${n}`);
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.style.borderColor = "#ff9933";
    el.style.background = "#1d1710";
    setTimeout(() => {
      el.style.borderColor = "";
      el.style.background = "";
    }, 1600);
  }
}

export function useStats() {
  const [stats, setStats] = useState<{
    episode_count: number;
    caption_count: number;
    total_duration_sec: number;
    total_words: number;
    chunk_count: number;
  } | null>(null);
  useEffect(() => {
    fetch("/api/stats")
      .then((r) => r.json())
      .then(setStats)
      .catch(() => {});
  }, []);
  return stats;
}

export function StatsStrip({ stats }: { stats: ReturnType<typeof useStats> }) {
  if (!stats) return null;
  const hours = (stats.total_duration_sec / 3600).toFixed(1);
  const words = (n: number) =>
    n >= 1000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : `${n}`;
  const items = [
    [String(stats.episode_count), "EPISODES"],
    [`${hours}h`, "OF BROADCASTS"],
    [words(stats.total_words), "WORDS TRANSCRIBED"],
    [words(stats.chunk_count), "RETRIEVABLE PASSAGES"],
  ];
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 border border-[#26272b] rounded-lg overflow-hidden divide-x divide-y sm:divide-y-0 divide-[#26272b]">
      {items.map(([v, l]) => (
        <div key={l} className="px-4 py-3 bg-[#0e0e10]">
          <div className="display text-2xl sm:text-3xl text-white">{v}</div>
          <div className="mono text-[9.5px] tracking-[0.16em] text-[#6b6a66] mt-1">{l}</div>
        </div>
      ))}
    </div>
  );
}
