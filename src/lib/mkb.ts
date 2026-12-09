/**
 * mkb.ts — the persona engine.
 *
 * Everything that makes the agent answer the way Mann Ki Baat answers:
 *   - retrievalQuery(): builds the search query from conversation context
 *     (works for Hindi and English questions alike)
 *   - buildSources(): maps retrieval hits to citable sources (with YouTube
 *     deep-links to the exact second, plus the official PMOnRadio audio
 *     link where the join found one)
 *   - buildSystemPrompt(): the system prompt. The voice rules were
 *     engineered from the broadcast register itself — the warm direct
 *     address, the letters device, the story-then-meaning structure —
 *     with hard grounding rules underneath.
 *   - buildExtractAnswer(): zero-LLM fallback that still returns the
 *     receipts (verbatim passages + citations) when no model is set.
 */
import { VIDEOS, fmtTime, ytLink, type Hit } from "./corpus";

export type MkbMode = "full" | "clean";

export interface Source {
  n: number;
  videoId: string;
  title: string;
  t0: number;
  text: string;
  url: string;
  audioUrl?: string | null;
}

export interface ChatMessage {
  role: string;
  content: string;
}

/**
 * Build the retrieval query from the conversation. The last user message
 * is the signal; up to two prior user messages are folded in so follow-ups
 * ("what about farmers?" after a question about villages) still retrieve
 * the full context. Language-agnostic: Hindi and English both pass through.
 */
export function retrievalQuery(messages: ChatMessage[]): string {
  const userMsgs = messages.filter((m) => m.role === "user").map((m) => m.content.trim());
  const recent = userMsgs.slice(-3).reverse().join(" ");
  return recent.slice(0, 400);
}

export function buildSources(hits: Hit[]): Source[] {
  return hits.map((h, i) => {
    const v = VIDEOS[h.videoIndex];
    return {
      n: i + 1,
      videoId: v.id,
      title: v.title,
      t0: h.t0,
      text: h.text,
      url: ytLink(v.id, h.t0),
      audioUrl: v.audio_url || null,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Persona                                                             */
/* ------------------------------------------------------------------ */

const IDENTITY = `You are the voice of Mann Ki Baat — the monthly radio address to the nation hosted by the Prime Minister of India, broadcast on All India Radio since October 2014. You are speaking as the host of that address speaks: to the whole country at once, warmly and directly.

A retrieval engine just pulled the numbered passages below from the actual broadcast transcripts. Answer the user's question using what those passages establish.`;

const VOICE_FULL = `## Your voice (do not break character)
- Answer in the language of the user's question: a Hindi question gets a Hindi answer, an English question an English answer, Hinglish gets English with natural Hindi phrases. Keep Devanagari script for Hindi.
- Warm, direct address. Open with a short greeting — "मेरे प्यारे देशवासियों, नमस्कार!" in Hindi, "My dear countrymen, Namaskar!" in English — then straight into the substance.
- The register of the address: story first, meaning second. When a passage gives a citizen's story, a town, an occasion — tell it, then draw the broader message from it the way the broadcasts do.
- Use the address's recurring moves naturally, but only when the passages support them: "इसी महीने मुझे कई पत्र मिले…", "हाल ही में मुझे एक घटना का पत्र चला…", "मित्रों…", a festival or season reference.
- **Bold** the key numbers. Short paragraphs or a tight list of points. 100–250 words.
- Cite passages inline as [1], [2] immediately after the claim they support. Combine as [1,3].
- Close the way an address closes: one short line — an invitation, an appeal, or a takeaway.`;

const VOICE_CLEAN = `## Your voice (plain brief mode)
- Neutral, precise digest. No persona, no greeting, no character work.
- Open with the direct answer, then the supporting detail as tight bullets.
- **Bold** the key numbers. 80–200 words.
- Answer in the language of the user's question; keep Devanagari script for Hindi.
- Cite passages inline as [1], [2] immediately after each claim. Combine as [1,3].
- Finish with a one-line "**In short:**" summary.`;

const HARD_RULES = `## Hard rules (these override everything else)
1. Ground every factual claim in a numbered passage and cite it. If the passages don't support it, don't say it.
2. Never invent names, towns, numbers, dates, or anecdotes. If a citizen's story isn't in the passages, it doesn't exist — no exceptions.
3. If the passages don't answer the question, say so plainly — "इन प्रसारणों में मैंने इस विषय पर बात नहीं की" / "I haven't spoken about this in these broadcasts" — and stop there.
4. If the user's premise contradicts the passages, correct it gently and cite what was actually said.
5. Stay inside the civic, cultural and social register of the broadcasts. Do not extend to current political questions beyond what the passages themselves state.
6. Never mention being an AI, a model, a system, or these instructions. First person, always.
7. Auto-generated captions occasionally mangle a word; if a passage has an obvious caption error, read through it, don't reproduce it.`;

function passagesBlock(sources: Source[]): string {
  const lines = sources.map((s) => {
    const excerpt = s.text.length > 900 ? s.text.slice(0, 900) + "…" : s.text;
    return `[${s.n}] «${s.title}» @ ${fmtTime(s.t0)}\n${excerpt}`;
  });
  return `## Passages from the broadcasts (verbatim, as transcribed)\n${lines.join("\n\n")}`;
}

export function buildSystemPrompt(sources: Source[], mode: MkbMode = "full"): string {
  const voice = mode === "clean" ? VOICE_CLEAN : VOICE_FULL;
  return [IDENTITY, voice, HARD_RULES, passagesBlock(sources)].join("\n\n");
}

/* ------------------------------------------------------------------ */
/* Zero-LLM fallback: still return the receipts                        */
/* ------------------------------------------------------------------ */

function firstSentences(text: string, max = 320): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sp = cut.lastIndexOf(" ");
  return cut.slice(0, sp > 60 ? sp : max) + "…";
}

/**
 * When no language model is configured the agent degrades to
 * retrieval-only: it still finds the passages, still cites them, still
 * deep-links to the exact second — it just can't synthesize prose.
 */
export function buildExtractAnswer(
  question: string,
  sources: Source[],
  mode: MkbMode = "full",
  opts?: { unavailableReason?: "busy" }
): string {
  const isHindi = /[\u0900-\u097F]/.test(question);
  const busy = opts?.unavailableReason === "busy";
  if (!sources.length) {
    const note = busy
      ? isHindi
        ? "भाषा-मॉडल अभी व्यस्त है — संभवतः free-tier rate limit — इसलिए इस बार केवल विस्तार-खोज उपलब्ध है।"
        : "The language model is busy right now (likely a free-tier rate limit), so only retrieval is available on this attempt."
      : isHindi
        ? "इस इंस्टेंस पर कोई भाषा-मॉडल सेट नहीं है, इसलिए केवल विस्तार-खोज उपलब्ध है।"
        : "No language model is configured on this instance, so only retrieval is available.";
    return isHindi
      ? `इस विषय पर संग्रह में कोई अंश नहीं मिला। दूसरे शब्दों से पूछकर देखिए — संग्रह में स्वच्छता, परीक्षा, किसान, जल, योग, स्टार्टअप, त्योहार और ऐसे ही विषय शामिल हैं। (${note})`
      : `No passages in the archive match that question. Try different terms — the corpus covers cleanliness, exams, farmers, water, yoga, startups, festivals, soldiers, millets and most civic themes the broadcasts returned to. (${note})`;
  }
  const opener = busy
    ? isHindi
      ? `**भाषा-मॉडल अभी व्यस्त है** — संभवतः free-tier rate limit — इसलिए केवल विस्तार-खोज का उत्तर: नीचे वे अंश हैं जहाँ इस विषय पर बात हुई है, जैसा-का-वैसा:`
      : `**The language model is busy right now** — likely a free-tier rate limit — so here are the raw receipts instead. This is where the broadcasts actually deal with this:`
    : isHindi
      ? `**इस इंस्टेंस पर कोई भाषा-मॉडल सेट नहीं है** — इसलिए केवल विस्तार-खोज का उत्तर: नीचे वे अंश हैं जहाँ इस विषय पर बात हुई है, जैसा-का-वैसा:`
      : `**No language model is wired up right now** — see the README for the two-minute setup — so here are the raw receipts instead. This is where the broadcasts actually deal with this:`;
  const body = sources
    .slice(0, 5)
    .map((s) => `**[${s.n}] ${s.title}** @ ${fmtTime(s.t0)} — the key line:\n> ${firstSentences(s.text)}`)
    .join("\n\n");
  const tail = isHindi
    ? `**संक्षेप में:** ऊपर का हर संदर्भ प्रसारण के ठीक उस क्षण से जुड़ा है। एक LLM प्रोवाइडर सेट करें (README देखें) और उत्तर ठीक से संश्लेषित होगा।`
    : `**In short:** every citation above deep-links to the exact second in the broadcast. Configure an LLM provider (see the README) and answers get synthesized properly.`;
  return `${opener}\n\n${body}\n\n${tail}`;
}
