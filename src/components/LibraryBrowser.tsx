"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

export interface EpisodeRow {
  id: string;
  episode: number | null;
  title: string;
  era: string;
  date: string | null;
  duration: number;
  views: number | null;
  words: number;
  hasAudio: boolean;
  noCaptions: boolean;
}

function fmtDur(s: number): string {
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${m % 60}m`;
  return `${m}m`;
}

function fmtDate(d: string | null): string {
  if (!d) return "—";
  return new Date(d + "T00:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function LibraryBrowser({ episodes }: { episodes: EpisodeRow[] }) {
  const [q, setQ] = useState("");
  const [era, setEra] = useState<string>("ALL");

  const eraList = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of episodes) counts.set(v.era, (counts.get(v.era) || 0) + 1);
    return ["ALL", ...[...counts.entries()].sort((a, b) => b[0].localeCompare(a[0])).map((e) => e[0])];
  }, [episodes]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return episodes.filter((v) => {
      if (era !== "ALL" && v.era !== era) return false;
      if (!needle) return true;
      return (
        v.title.toLowerCase().includes(needle) ||
        String(v.episode ?? "").includes(needle) ||
        (v.date || "").includes(needle)
      );
    });
  }, [episodes, q, era]);

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filter episodes — number, title, date…"
          className="flex-1 rounded-lg border border-[#33353a] bg-[#131315] px-3.5 py-2.5 text-[13.5px] text-[#e9e7e2] placeholder:text-[#5c5b58] outline-none focus:border-[#ff9933] transition-colors"
        />
        <div className="mono text-[10px] text-[#6b6a66] whitespace-nowrap">
          {filtered.length} / {episodes.length} EPISODES
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 mt-3">
        {eraList.map((s) => {
          const active = era === s;
          return (
            <button
              key={s}
              onClick={() => setEra(s)}
              className={`mono text-[10px] tracking-[0.08em] px-2.5 py-1.5 rounded-md border transition-colors ${
                active
                  ? "bg-[#ff9933] border-[#ff9933] text-[#1a1206]"
                  : "border-[#26272b] text-[#9b9a95] hover:text-white hover:border-[#33353a]"
              }`}
            >
              {s}
            </button>
          );
        })}
      </div>
      <div className="mt-5 grid gap-2">
        {filtered.map((v) => (
          <Link
            key={v.id}
            href={`/library/${v.id}`}
            className="group flex items-center gap-4 rounded-lg border border-[#26272b] bg-[#0e0e10] px-4 py-3 card-hover"
          >
            <div className="display text-[22px] text-[#ff9933] w-14 shrink-0" title="Episode">
              {v.episode ? `#${v.episode}` : "—"}
            </div>
            <div className="min-w-0 flex-1">
              <div className="mono text-[9px] tracking-[0.14em] text-[#ff9933]">
                {v.era}
                {v.noCaptions ? " · NO CAPTIONS — AUDIO ONLY" : ""}
              </div>
              <div className="text-[13.5px] text-[#cfcdc7] group-hover:text-white leading-snug mt-1 line-clamp-2">
                {v.title}
              </div>
            </div>
            <div className="mono text-[10px] text-[#6b6a66] text-right shrink-0 leading-relaxed">
              <div>{fmtDate(v.date)}</div>
              <div>
                {fmtDur(v.duration)} · {v.words.toLocaleString()}w
                {v.hasAudio ? " · ♪" : ""}
              </div>
            </div>
          </Link>
        ))}
        {filtered.length === 0 && (
          <div className="mono text-[12px] text-[#6b6a66] py-10 text-center border border-dashed border-[#26272b] rounded-lg">
            nothing matches this filter
          </div>
        )}
      </div>
    </div>
  );
}
