import Shell from "@/components/Shell";
import Link from "next/link";
import { VIDEOS, CHUNKS, STATS, fmtTime } from "@/lib/corpus";

export const metadata = { title: "Insights — the archive, quantified" };

function Bar({ label, value, max, unit }: { label: string; value: number; max: number; unit?: string }) {
  const pct = max > 0 ? Math.max(2, (value / max) * 100) : 0;
  return (
    <div className="group">
      <div className="flex justify-between items-baseline mb-1 gap-3">
        <span className={`text-[12.5px] text-[#cfcdc7] group-hover:text-white transition-colors truncate ${/[\u0900-\u097F]/.test(label) ? "deva" : ""}`}
          title={label}
        >
          {label}
        </span>
        <span className="mono text-[11px] text-[#9b9a95] shrink-0 ml-3">
          {value.toLocaleString()}
          {unit || ""}
        </span>
      </div>
      <div className="h-[7px] rounded-sm bg-[#17181a] overflow-hidden">
        <div
          className="h-full rounded-sm bg-gradient-to-r from-[#b36b1f] to-[#ff9933] transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/** Count a theme across the corpus with both-script aliases. */
function countTheme(aliases: string[]): number {
  let n = 0;
  for (const v of VIDEOS) {
    for (const [, text] of v.timeline) {
      for (const a of aliases) {
        let idx = text.indexOf(a);
        while (idx !== -1) {
          n++;
          idx = text.indexOf(a, idx + a.length);
        }
      }
    }
  }
  return n;
}

export default function InsightsPage() {
  const fullText = VIDEOS.map((v) => v.timeline.map((x) => x[1]).join(" ")).join(" ");

  // ---- themes, both scripts (label shown bilingually)
  const themes: [string, number][] = ([
    ["स्वच्छता · CLEANLINESS", countTheme(["स्वच्छता", "स्वच्छ", "cleanliness", "swachh"])],
    ["परीक्षा · EXAMS", countTheme(["परीक्षा", "exam"])],
    ["किसान · FARMERS", countTheme(["किसान", "farmer", "खेती"])],
    ["जल · WATER", countTheme(["जल", "पानी", "water"])],
    ["योग · YOGA", countTheme(["योग", "yoga"])],
    ["स्टार्टअप · STARTUPS", countTheme(["स्टार्टअप", "startup", "innovation", "नवाचार"])],
    ["खेल · SPORTS", countTheme(["खेल", "खिलाड़ी", "sport", "athlete", "cricket"])],
    ["सैनिक · SOLDIERS", countTheme(["सैनिक", "जवान", "soldier", "फौज", "सेना"])],
    ["त्योहार · FESTIVALS", countTheme(["त्योहार", "उत्सव", "festival"])],
    ["महिला · WOMEN", countTheme(["महिला", "नारी", "बेटी", "woman", "daughter"])],
    ["पुस्तक · BOOKS", countTheme(["किताब", "पुस्तक", "book"])],
    ["गांधी · GANDHI", countTheme(["गांधी", "Gandhi"])],
    ["कोरोना · COVID", countTheme(["कोरोना", "covid", "corona"])],
    ["पर्यावरण · ENVIRONMENT", countTheme(["पर्यावरण", "environment", "प्रकृति"])],
    ["बाजरा · MILLETS", countTheme(["बाजरा", "मिलट", "millet"])],
    ["खिलौना · TOYS", countTheme(["खिलौना", "toy"])],
  ] as [string, number][]).sort((a, b) => b[1] - a[1]);

  // ---- how the address talks (phrase frequencies, Devanagari)
  const countRe = (re: RegExp) => (fullText.match(re) || []).length;
  const phrases: [string, number][] = ([
    ["“मेरे प्यारे देशवासियों”", countRe(/प्यारे देशवासियों/g)],
    ["“नमस्कार”", countRe(/नमस्कार/g)],
    ["“मन की बात”", countRe(/मन की बात/g)],
    ["“आपके पत्र / पत्र मिले”", countRe(/(आपके पत्र|पत्र मिले|पत्र पढ़|letters?)/g)],
    ["“इसी महीने”", countRe(/इसी महीने|इस महीने/g)],
    ["“शुभकामनाएं”", countRe(/शुभकामनाएं|शुभकामना/g)],
    ["“बढ़ते”", countRe(/बढ़ते/g)],
    ["“मित्रों”", countRe(/मित्रों/g)],
    ["“नई ऊर्जा”", countRe(/नई ऊर्जा/g)],
    ["“हमारी संस्कृति”", countRe(/हमारी संस्कृति/g)],
  ] as [string, number][]).sort((a, b) => b[1] - a[1]);

  // ---- broadcast cadence by month
  const byMonth = new Map<string, number>();
  for (const v of VIDEOS) {
    if (!v.date) continue;
    const ym = v.date.slice(0, 7);
    byMonth.set(ym, (byMonth.get(ym) || 0) + 1);
  }
  const months = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const monthLabel = (ym: string) => {
    const [y, m] = ym.split("-");
    return new Date(`${y}-${m}-01T00:00:00Z`).toLocaleDateString("en-US", {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    });
  };

  const eras = Object.entries(STATS.era_counts).sort((a, b) => b[0].localeCompare(a[0]));
  const mostViewed = [...VIDEOS]
    .filter((v) => v.views)
    .sort((a, b) => (b.views || 0) - (a.views || 0))
    .slice(0, 6);
  const longest = [...VIDEOS].sort((a, b) => b.duration - a.duration).slice(0, 6);

  const hours = (STATS.total_duration_sec / 3600).toFixed(1);
  const bigStats: [string, string, string][] = [
    [String(STATS.caption_count), "EPISODES TRANSCRIBED", `of ${STATS.episode_count} in the archive`],
    [`${hours}h`, "OF BROADCASTS", `${(STATS.total_words / 1000).toFixed(0)}k words`],
    [String(STATS.chunk_count), "RETRIEVAL PASSAGES", "BM25 indexed, both scripts"],
    [`${STATS.hi_episodes}/${STATS.en_episodes}`, "HINDI / ENGLISH", "bilingual by construction"],
  ];

  return (
    <Shell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-12 pb-20">
        <div className="mono text-[10.5px] tracking-[0.22em] text-[#ff9933] mb-4">
          THE ARCHIVE, QUANTIFIED
        </div>
        <h1 className="display text-[clamp(2.4rem,7vw,4.5rem)] text-white">
          Insights<span className="text-[#ff9933]">.</span>
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-[#9b9a95] max-w-2xl">
          Every number below is computed live from the harvested transcripts at page
          render — counted in both scripts, since the archive itself is bilingual.
        </p>

        <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-2">
          {bigStats.map(([v, l, s]) => (
            <div key={l} className="rounded-lg border border-[#26272b] bg-[#0e0e10] px-4 py-4">
              <div className="display text-3xl text-white">{v}</div>
              <div className="mono text-[9.5px] tracking-[0.14em] text-[#9b9a95] mt-1">{l}</div>
              <div className="mono text-[9px] text-[#5c5b58] mt-0.5">{s}</div>
            </div>
          ))}
        </div>

        <div className="mt-12 grid gap-10 md:grid-cols-2">
          <section>
            <h2 className="display text-xl text-white mb-4">
              What the address returns to<span className="text-[#ff9933]">.</span>
            </h2>
            <div className="space-y-3">
              {themes.map(([label, n]) => (
                <Bar key={label} label={label} value={n} max={themes[0][1]} unit="×" />
              ))}
            </div>
          </section>
          <section>
            <h2 className="display text-xl text-white mb-4">
              How the address talks<span className="text-[#ff9933]">.</span>
            </h2>
            <div className="space-y-3">
              {phrases.map(([label, n]) => (
                <Bar key={label} label={label} value={n} max={phrases[0][1]} unit="×" />
              ))}
            </div>
            <p className="mono text-[10px] text-[#5c5b58] mt-4 leading-relaxed">
              PHRASE FREQUENCY ACROSS ALL {STATS.caption_count} TRANSCRIBED EPISODES
            </p>
          </section>
        </div>

        <section className="mt-12">
          <h2 className="display text-xl text-white mb-4">
            Broadcast cadence<span className="text-[#ff9933]">.</span>
          </h2>
          <div className="flex items-end gap-[3px] h-28 overflow-x-auto pb-1">
            {months.map(([ym, n]) => (
              <div key={ym} className="flex-1 min-w-[10px] group relative" title={`${monthLabel(ym)}: ${n} episode${n > 1 ? "s" : ""}`}>
                <div
                  className="w-full rounded-t-sm bg-gradient-to-t from-[#b36b1f] to-[#ff9933] group-hover:to-[#ffc38c] transition-all"
                  style={{ height: `${(n / Math.max(...byMonth.values())) * 100}%` }}
                />
                <div className="mono text-[7.5px] text-[#5c5b58] text-center mt-1 rotate-45 origin-left whitespace-nowrap">
                  {monthLabel(ym)}
                </div>
              </div>
            ))}
          </div>
          <p className="mono text-[10px] text-[#5c5b58] mt-4">
            ONE BAR PER MONTH SINCE OCTOBER 2014 — THE MONTHS THE RADIO WENT QUIET ARE
            DATA TOO.
          </p>
        </section>

        <section className="mt-12">
          <h2 className="display text-xl text-white mb-4">
            Episodes per year<span className="text-[#ff9933]">.</span>
          </h2>
          <div className="space-y-3 max-w-2xl">
            {eras.map(([label, n]) => (
              <Bar key={label} label={label} value={n} max={eras[0][1]} unit=" episodes" />
            ))}
          </div>
        </section>

        <div className="mt-12 grid gap-10 md:grid-cols-2">
          <section>
            <h2 className="display text-xl text-white mb-4">
              Most viewed<span className="text-[#ff9933]">.</span>
            </h2>
            <div className="space-y-2">
              {mostViewed.map((v) => (
                <Link
                  key={v.id}
                  href={`/library/${v.id}`}
                  className="flex gap-3 rounded-lg border border-[#26272b] bg-[#0e0e10] px-3.5 py-2.5 card-hover"
                >
                  <span className="mono text-[11px] text-[#ff9933] pt-0.5">
                    {((v.views || 0) / 1000).toFixed(0)}k
                  </span>
                  <span className="text-[12.5px] text-[#cfcdc7] leading-snug line-clamp-2">
                    {v.title}
                  </span>
                </Link>
              ))}
            </div>
          </section>
          <section>
            <h2 className="display text-xl text-white mb-4">
              Longest addresses<span className="text-[#ff9933]">.</span>
            </h2>
            <div className="space-y-2">
              {longest.map((v) => (
                <Link
                  key={v.id}
                  href={`/library/${v.id}`}
                  className="flex gap-3 rounded-lg border border-[#26272b] bg-[#0e0e10] px-3.5 py-2.5 card-hover"
                >
                  <span className="mono text-[11px] text-[#ff9933] pt-0.5">
                    {fmtTime(v.duration)}
                  </span>
                  <span className="text-[12.5px] text-[#cfcdc7] leading-snug line-clamp-2">
                    {v.title}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </Shell>
  );
}
