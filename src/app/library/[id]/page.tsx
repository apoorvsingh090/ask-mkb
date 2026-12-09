import Shell from "@/components/Shell";
import Link from "next/link";
import { notFound } from "next/navigation";
import { VIDEOS, fmtTime, ytLink } from "@/lib/corpus";

export function generateStaticParams() {
  return VIDEOS.map((v) => ({ id: v.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = VIDEOS.find((x) => x.id === id);
  return { title: v ? `#${v.episode ?? "?"} ${v.title} — transcript` : "Transcript" };
}

export default async function EpisodePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = VIDEOS.find((x) => x.id === id);
  if (!v) notFound();

  // group timeline into ~28s paragraphs for readability
  const paras: { t: number; parts: string[] }[] = [];
  let cur: { t: number; parts: string[] } | null = null;
  for (const [t, text] of v.timeline) {
    if (!cur || t - cur.t > 28) {
      cur = { t, parts: [text] };
      paras.push(cur);
    } else {
      cur.parts.push(text);
    }
  }
  const isDeva = v.lang === "hi";

  return (
    <Shell>
      <article className="max-w-3xl mx-auto px-4 sm:px-6 pt-10 pb-24">
        <Link
          href="/library"
          className="mono text-[10px] tracking-[0.16em] text-[#6b6a66] hover:text-[#ff9933] transition-colors"
        >
          ← BACK TO LIBRARY
        </Link>
        <div className="mono text-[10px] tracking-[0.16em] text-[#ff9933] mt-6">
          {v.era} · {v.date || "date unknown"} · {fmtTime(v.duration)}
          {v.views ? ` · ${v.views.toLocaleString()} VIEWS` : ""}
          {v.lang === "hi" ? " · हिंदी" : " · ENGLISH"}
        </div>
        <h1 className="text-[clamp(1.6rem,5vw,2.8rem)] text-white mt-3 leading-[1.1]">
          <span className="display text-[#ff9933] mr-2">
            {v.episode ? `#${v.episode}` : ""}
          </span>
          <span className={isDeva ? "deva font-semibold" : "display"}>{v.title}</span>
        </h1>
        <div className="mt-5 flex flex-wrap gap-2">
          <a
            href={ytLink(v.id, 0)}
            target="_blank"
            rel="noreferrer"
            className="display text-[14px] tracking-wider px-3.5 py-2 rounded-md bg-[#ff9933] text-[#1a1206] hover:bg-[#ffb266] transition-colors"
          >
            ▶ WATCH ON YOUTUBE
          </a>
          {v.audio_url && (
            <a
              href={v.audio_url}
              target="_blank"
              rel="noreferrer"
              className="display text-[14px] tracking-wider px-3.5 py-2 rounded-md bg-[#152818] text-[#7fc98a] border border-[#234d2e] hover:text-[#3fb950] hover:border-[#3fb950] transition-colors"
              title="Official broadcast audio (PMOnRadio / NIC webcast)"
            >
              ♪ आधिकारिक ऑडियो सुनें
            </a>
          )}
          <a
            href={`/?q=${encodeURIComponent(
              `In episode ${v.episode ?? ""} ("${v.title.slice(0, 60)}"), what are the main themes and stories?`
            )}`}
            className="display text-[14px] tracking-wider px-3.5 py-2 rounded-md border border-[#33353a] text-[#9b9a95] hover:text-white hover:border-[#4a4c52] transition-colors"
          >
            ✦ ASK ABOUT THIS EPISODE
          </a>
          <a
            href={`/api/transcript?id=${v.id}`}
            className="display text-[14px] tracking-wider px-3.5 py-2 rounded-md border border-[#33353a] text-[#9b9a95] hover:text-white hover:border-[#4a4c52] transition-colors"
          >
            ↓ RAW JSON
          </a>
        </div>
        {v.no_captions || paras.length === 0 ? (
          <div className="border border-[#26272b] rounded-xl bg-[#0c0c0e] px-6 py-14 text-center">
            <div className="display text-2xl text-white">No captions on YouTube</div>
            <p className="mono text-[11px] text-[#6b6a66] mt-3 leading-relaxed">
              YouTube never generated captions for this upload — a known gap in the
              2017–2019 era of the archive.
              {v.audio_url ? (
                <>
                  {" "}
                  The official broadcast audio is available above (PMOnRadio), so nothing
                  is lost — it just isn&apos;t text-searchable in this corpus.
                </>
              ) : null}
            </p>
          </div>
        ) : (
          <div className="border border-[#26272b] rounded-xl overflow-hidden">
            <div className="hairline bg-[#0e0e10] px-4 py-2.5 mono text-[10px] tracking-[0.16em] text-[#6b6a66] flex justify-between">
              <span>
                FULL TRANSCRIPT · {v.source === "hi_auto" || v.source === "auto"
                  ? "AUTO-CAPTIONS"
                  : v.source.toUpperCase()}{" "}
                · {v.lang === "hi" ? "हिंदी" : "ENGLISH"}
              </span>
              <span>{v.words.toLocaleString()} WORDS</span>
            </div>
            <div className="bg-[#0c0c0e] px-4 sm:px-6 py-6">
              {paras.map((p, i) => (
                <div key={i} className="flex gap-4 group">
                  <a
                    href={ytLink(v.id, p.t)}
                    target="_blank"
                    rel="noreferrer"
                    className="mono text-[10.5px] text-[#6b6a66] hover:text-[#ff9933] pt-1 w-[52px] shrink-0 text-right transition-colors"
                    title="Open at this moment on YouTube"
                  >
                    {fmtTime(p.t)}
                  </a>
                  <p className={`text-[14.5px] text-[#d8d6d1] flex-1 ${isDeva ? "deva leading-[1.95]" : "leading-[1.8]"}`}>
                    {p.parts.join(" ")}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </article>
    </Shell>
  );
}
