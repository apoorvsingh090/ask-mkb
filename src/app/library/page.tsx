import Shell from "@/components/Shell";
import LibraryBrowser, { type EpisodeRow } from "@/components/LibraryBrowser";
import GrepPanel from "@/components/GrepPanel";
import { VIDEOS, STATS } from "@/lib/corpus";

export const metadata = { title: "Library — every episode, transcribed" };

export default function LibraryPage() {
  const rows: EpisodeRow[] = VIDEOS.map((v) => ({
    id: v.id,
    episode: v.episode,
    title: v.title,
    era: v.era,
    date: v.date,
    duration: v.duration,
    views: v.views,
    words: v.words,
    hasAudio: Boolean(v.audio_url),
    noCaptions: Boolean(v.no_captions),
  }));
  const hours = (STATS.total_duration_sec / 3600).toFixed(1);
  return (
    <Shell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-12 pb-20">
        <div className="mono text-[10.5px] tracking-[0.22em] text-[#ff9933] mb-4">
          THE COMPLETE ARCHIVE
        </div>
        <h1 className="display text-[clamp(2.4rem,7vw,4.5rem)] text-white">
          The Library<span className="text-[#ff9933]">.</span>
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-[#9b9a95] max-w-2xl">
          Every broadcast in{" "}
          <a
            className="link-saffron"
            href="https://www.youtube.com/playlist?list=PLBG6UuYpOcTvg9ALz7cJelclMi1oc7TQp"
            target="_blank"
            rel="noreferrer"
          >
            the official playlist
          </a>{" "}
          — {STATS.caption_count} of {STATS.episode_count} episodes transcribed (
          {STATS.hi_episodes} Hindi, {STATS.en_episodes} English), {hours} hours of
          broadcasts, {STATS.total_words.toLocaleString()} words. Episodes without
          YouTube captions link to the official{" "}
          <a
            className="link-saffron"
            href="https://pmonradio.nic.in/archives.html"
            target="_blank"
            rel="noreferrer"
          >
            PMOnRadio audio
          </a>{" "}
          instead.
        </p>

        <section id="grep" className="mt-10">
          <h2 className="display text-2xl text-white mb-1">
            Grep the corpus<span className="text-[#ff9933]">.</span>
          </h2>
          <p className="text-[13px] text-[#9b9a95] mb-4">
            Full-text BM25 search across every passage ever spoken on the broadcasts —
            Hindi and English both indexed, with a theme bridge across scripts. Results
            link to the exact second.
          </p>
          <GrepPanel />
        </section>

        <section className="mt-14">
          <h2 className="display text-2xl text-white mb-1">
            Browse every episode<span className="text-[#ff9933]">.</span>
          </h2>
          <p className="text-[13px] text-[#9b9a95] mb-4">
            Click any episode for the full timestamped transcript.
          </p>
          <LibraryBrowser episodes={rows} />
        </section>
      </div>
    </Shell>
  );
}
