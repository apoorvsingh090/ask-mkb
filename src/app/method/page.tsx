import Shell from "@/components/Shell";
import { STATS } from "@/lib/corpus";

export const metadata = { title: "Method — how this was built" };

const hours = (STATS.total_duration_sec / 3600).toFixed(1);

const STEPS: { n: string; title: string; body: string }[] = [
  {
    n: "01",
    title: "Harvest",
    body: `The official playlist was enumerated with yt-dlp and every caption track pulled — ${STATS.caption_count} of ${STATS.episode_count} episodes transcribed (${STATS.hi_episodes} Hindi, ${STATS.en_episodes} English), ${hours} hours, ${STATS.total_words.toLocaleString()} words. Each transcript keeps per-line timestamps so any claim traces back to the exact second it was spoken. The PMOnRadio archive was scraped in parallel: 129 episodes matched to their official broadcast audio.`,
  },
  {
    n: "02",
    title: "Chunk",
    body: `Transcripts are cleaned (deduplicated caption artifacts removed) and segmented into ${STATS.chunk_count.toLocaleString()} overlapping ~50-second passages. Overlap means no idea gets cut in half at a chunk boundary. Hindi text is kept in Devanagari — the script the addresses actually speak in.`,
  },
  {
    n: "03",
    title: "Index — both scripts",
    body: `Every passage is indexed with a hand-tuned BM25 engine over two tokenizers: a Devanagari tokenizer (NFC + nukta folding, Hindi stopwords) and a Latin one (light stemming, English stopwords). Between them sits a theme bridge of ~110 recurring Mann Ki Baat themes applied symmetrically to documents and queries — so the English word "cleanliness" indexes स्वच्छता, and a Hindi question finds English passages. Retrieval runs in-memory, server-side, in single-digit milliseconds.`,
  },
  {
    n: "04",
    title: "Answer",
    body: `The top passages are injected into a persona prompt engineered from the broadcast register — the warm direct address, the letters device, the story-then-meaning structure — then a language model answers in first person, in the language of the question, citing passages inline as [1], [2], [3]. Clicking a citation shows the verbatim passage and deep-links to that moment on YouTube.`,
  },
  {
    n: "05",
    title: "Guard-rails",
    body: `The agent's hard rules: every claim traced to a numbered passage; never invent names, towns, numbers or anecdotes (if a citizen's story isn't in the passages, it doesn't exist); say plainly when something falls outside the archive; stay in the civic and cultural register of the broadcasts. The "Plain Brief" toggle keeps the grounding and drops the voice.`,
  },
];

export default function MethodPage() {
  return (
    <Shell>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-12 pb-20">
        <div className="mono text-[10.5px] tracking-[0.22em] text-[#ff9933] mb-4">
          THE PIPELINE, EXPLAINED
        </div>
        <h1 className="display text-[clamp(2.4rem,7vw,4.5rem)] text-white">
          Method<span className="text-[#ff9933]">.</span>
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-[#9b9a95] max-w-2xl">
          This is a retrieval-grounded agent, not a chatbot with opinions. Every answer
          is assembled from real broadcast passages, and every citation is verifiable.
        </p>

        <div className="mt-10 space-y-0">
          {STEPS.map((s, i) => (
            <div key={s.n} className={`flex gap-5 py-6 ${i > 0 ? "border-t border-[#1e1f22]" : ""}`}>
              <div className="display text-2xl text-[#ff9933] w-12 shrink-0">{s.n}</div>
              <div>
                <h2 className="display text-xl text-white tracking-wide">{s.title}</h2>
                <p className="mt-2 text-[14px] leading-[1.75] text-[#9b9a95]">{s.body}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-10 rounded-xl border border-[#26272b] bg-[#0e0e10] p-5">
          <div className="mono text-[10px] tracking-[0.16em] text-[#ff9933] mb-3">
            HONESTY BOX
          </div>
          <p className="text-[13.5px] leading-relaxed text-[#9b9a95]">
            This is an unofficial research tool, not affiliated with, run by, or endorsed
            by the Prime Minister&apos;s Office or the Government of India. The transcripts
            are auto-generated captions of publicly available uploads; the audio links
            point to the official PMOnRadio archive. Answers are AI-synthesized in the
            documented register of the broadcasts and grounded in cited passages — the
            transcripts are the real words; the answers are a model&apos;s best
            reconstruction of how the address would respond. Auto-captions occasionally
            mangle a word; timestamps point at the right moments regardless. Broadcast{" "}
            {STATS.episode_count} episodes are catalogued; episodes YouTube never
            captioned (mostly 2017–2019) are listed with their official audio instead of
            a transcript. Takedown: open an issue and it will be handled immediately.
          </p>
        </div>
      </div>
    </Shell>
  );
}
