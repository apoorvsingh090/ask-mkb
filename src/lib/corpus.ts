/**
 * corpus.ts — the in-memory bilingual retrieval engine.
 *
 * Loads the harvested corpus (src/data/corpus.json, built by
 * pipeline/build_corpus.py) and serves full-text search over every passage
 * spoken on every Mann Ki Baat broadcast in the archive.
 *
 * The corpus is predominantly Hindi (Devanagari auto-captions of the
 * broadcasts), with a few English episodes — and users ask in either
 * language. So the engine is bilingual by construction:
 *
 *   - Devanagari tokenizer — NFC + nukta folding (क़→क, ज़→ज …),
 *     Hindi stopword list, no stemming (Hindi morphology is handled by
 *     the bridge instead)
 *   - Latin tokenizer — the light suffix stemmer and English stopwords
 *     (same design as the original ask-lyle engine)
 *   - a theme BRIDGE applied symmetrically to documents and queries in
 *     BOTH scripts: "cleanliness" indexes स्वच्छता and vice-versa, so an
 *     English question finds Hindi passages and a Hindi question finds
 *     English ones. ~80 recurring Mann Ki Baat themes, both directions.
 *   - an episode-title overlap boost so passages from an episode literally
 *     about the question outrank incidental mentions
 *
 * Engine: hand-tuned BM25 (Okapi). The index is built once at module load;
 * queries answer in single-digit milliseconds with zero external services.
 */
import corpus from "@/data/corpus.json";

export interface VideoMeta {
  id: string;
  episode: number | null;
  title: string;
  title_yt: string;
  url: string;
  duration: number;
  views: number | null;
  date: string | null;
  date_match: string | null;
  era: string;
  words: number;
  lang: string;
  source: string;
  audio_url?: string | null;
  timeline: [number, string][];
  no_captions?: boolean;
}

export interface Chunk {
  v: number; // index into VIDEOS
  t0: number; // start seconds
  t1: number; // end seconds
  w: number; // word count
  text: string;
}

export interface Hit {
  videoIndex: number;
  t0: number;
  t1: number;
  text: string;
  score: number;
}

export interface CorpusStats {
  episode_count: number;
  caption_count: number;
  total_duration_sec: number;
  total_words: number;
  chunk_count: number;
  era_counts: Record<string, number>;
  hi_episodes: number;
  en_episodes: number;
  audio_count: number;
  earliest: string | null;
  latest: string | null;
}

const DATA = corpus as unknown as {
  videos: VideoMeta[];
  chunks: Chunk[];
  stats: CorpusStats;
};

export const VIDEOS: VideoMeta[] = DATA.videos;
export const CHUNKS: Chunk[] = DATA.chunks;
export const STATS: CorpusStats = DATA.stats;

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0)
    return `${h}:${String(m % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export function ytLink(id: string, t: number): string {
  return `https://www.youtube.com/watch?v=${id}&t=${Math.max(0, Math.floor(t))}s`;
}

/* ------------------------------------------------------------------ */
/* Latin tokenizer (English) — same design as the ask-lyle engine      */
/* ------------------------------------------------------------------ */

const STOPWORDS = new Set(
  `a an the and or but if then than that this these those i you he she it we they
   me him her them my your his its our their as at be been being by for from has
   have had here how into is of on so to was were what when where which who will
   with would could should do does did done not no nor too very can just about
   there also more most much many other another some any every each get got getting
   make makes making take takes taking go going goes want wants need needs know
   knows think thinks thing things stuff lot lots yeah okay ok right now well
   like really actually basically literally kind sort im ive dont doesnt didnt
   isnt arent wasnt werent wont cant gonna wanna gotta let lets say says said
   one two three way ways even still back good bad big small new old
   uh um oh hey hi`
    .split(/\s+/)
    .filter(Boolean)
);

/** Multi-word English compounds merged into single tokens. */
const COMPOUNDS: [RegExp, string][] = [
  [/mann\s*ki\s*baat/gi, "mkb"],
  [/swachh\s*bharat/gi, "swachhbharat"],
  [/start\s*-?\s*ups?/gi, "startup"],
  [/self\s*[-\s]?help\s*groups?/gi, "shg"],
  [/new\s*year/gi, "newyear"],
  [/board\s*exams?/gi, "exam"],
  [/prime\s*minister/gi, "pm"],
];

/** English synonym groups (raw words; stems unified at init). */
const SYNONYM_GROUPS: string[][] = [
  ["exam", "examination", "boards"],
  ["cleanliness", "clean"],
  ["covid", "corona", "coronavirus", "pandemic"],
  ["vaccine", "vaccination"],
  ["farmer", "kisan"],
  ["village", "gram"],
  ["student", "students"],
  ["startup", "entrepreneur", "entrepreneurs"],
  ["athlete", "sportsperson", "players"],
  ["festival", "celebration"],
  ["constitution", "constitutional"],
  ["freedom", "independence"],
  ["letter", "letters"],
  ["water", "waters"],
  ["river", "rivers"],
  ["clean", "swachh"],
  ["youth", "young"],
  ["innovation", "inventions"],
  ["toy", "toys"],
  ["millet", "millets"],
  ["weaver", "weaving"],
  ["tourism", "tourist"],
  ["gandhi", "gandhian"],
  ["speech", "address", "broadcast"],
];

/** Light suffix stemmer — deliberately conservative. */
function stem(w: string): string {
  let s = w;
  if (s.length <= 3) return s;
  if (s.endsWith("ies") && s.length > 4) {
    s = s.slice(0, -3) + "i";
  } else if (s.endsWith("ing") && s.length > 5) {
    s = s.slice(0, -3);
    if (/(.)\1$/.test(s) && s.length > 3) s = s.slice(0, -1);
  } else if (s.endsWith("ed") && s.length > 4) {
    s = s.slice(0, -2);
    if (/(.)\1$/.test(s) && s.length > 3) s = s.slice(0, -1);
  } else if (s.endsWith("s") && !s.endsWith("ss") && s.length > 3) {
    s = s.slice(0, -1);
  }
  if (s.endsWith("e") && s.length > 5) s = s.slice(0, -1);
  return s;
}

const SYNONYMS = (() => {
  const m = new Map<string, Set<string>>();
  for (const group of SYNONYM_GROUPS) {
    const stems = [...new Set(group.map((w) => stem(w.toLowerCase())))];
    for (const s of stems) {
      const cur = m.get(s) || new Set<string>();
      for (const x of stems) cur.add(x);
      m.set(s, cur);
    }
  }
  return m;
})();

/* ------------------------------------------------------------------ */
/* Devanagari tokenizer (Hindi)                                        */
/* ------------------------------------------------------------------ */

const HI_STOPWORDS = new Set(
  `का की के को से पर और यह ये वह वे है हैं हो हूँ हुए था थी थे ही भी तो जो कि ने
   एक दो में कभी कहीं परंतु लेकिन अब नहीं हम हमारे हमारी आप आपके आपकी मैं मेरी मेरा
   इस इसी उस उसी इन उन क्या कैसे कब क्यों अपने अपनी साथ लिए बहुत सब ऐसे ऐसा तरह
   रहा रहे रही देखा दिया किया गया होता होते होती चाहिए वाले वाली वाला ना तक
   अथवा अर्थात यानी फिर कौन कुछ सकता सकते चाहता चाहते बात बातें दिन दिनों
   समय बार ओर हुआ होगा दोनों जब तब कर करना करते करता`
    .split(/\s+/)
    .filter(Boolean)
);

/**
 * Nukta folding — ASR is inconsistent with ज़/फ़/ड़ etc.; unify to base
 * letters. Covers both the precomposed codepoints and the decomposed
 * form (base + U+093C combining nukta), which is what NFC actually emits.
 */
const NUKTA: Record<string, string> = {
  "क़": "क", "ख़": "ख", "ग़": "ग", "ज़": "ज", "फ़": "फ",
  "ड़": "ड", "ढ़": "ढ", "य़": "य",
  "\u0958": "क", "\u0959": "ख", "\u095A": "ग", "\u095B": "ज",
  "\u095C": "ड", "\u095D": "ढ", "\u095E": "फ", "\u095F": "य",
};

function foldNukta(s: string): string {
  let out = s.replace(/[क़ख़ग़ज़फ़ड़ढ़य़\u0958-\u095F]/g, (c) => NUKTA[c] || c);
  // decomposed form: base consonant + combining nukta (U+093C) — drop the mark
  out = out.replace(/([\u0915-\u092F])\u093C/g, "$1");
  return out;
}

function normalizeDev(s: string): string {
  return foldNukta(s.normalize("NFC"));
}

/* ------------------------------------------------------------------ */
/* The bridge — English <-> Hindi theme dictionary, both directions    */
/* ------------------------------------------------------------------ */

/**
 * Recurring Mann Ki Baat themes. Keys are English (post-stem) tokens;
 * values are Devanagari equivalents. Applied symmetrically: a document
 * containing स्वच्छता also indexes "cleanliness", and a query for
 * "cleanliness" also searches for स्वच्छता.
 */
const BRIDGE: Record<string, string[]> = {
  cleanliness: ["स्वच्छता"],
  clean: ["साफ", "स्वच्छ"],
  farmer: ["किसान"],
  agriculture: ["खेती", "कृषि"],
  farm: ["खेत"],
  crop: ["फसल"],
  soil: ["मिट्टी"],
  seed: ["बीज"],
  exam: ["परीक्षा"],
  student: ["छात्र", "विद्यार्थी"],
  teacher: ["शिक्षक"],
  education: ["शिक्षा"],
  school: ["विद्यालय", "स्कूल"],
  university: ["विश्वविद्यालय", "यूनिवर्सिटी"],
  college: ["कॉलेज"],
  water: ["जल", "पानी"],
  river: ["नदी"],
  rain: ["बारिश", "वर्षा"],
  monsoon: ["मानसून"],
  environment: ["पर्यावरण"],
  nature: ["प्रकृति"],
  tree: ["पेड़"],
  forest: ["जंगल"],
  mountain: ["पहाड़"],
  himalaya: ["हिमालय"],
  flower: ["फूल"],
  yoga: ["योग"],
  fitness: ["फिटनेस", "तंदुरुस्ती"],
  sport: ["खेल"],
  athlete: ["खिलाड़ी"],
  cricket: ["क्रिकेट"],
  soldier: ["सैनिक", "जवान"],
  army: ["सेना", "फौज"],
  border: ["सीमा", "सरहद"],
  police: ["पुलिस"],
  festival: ["त्योहार", "उत्सव"],
  culture: ["संस्कृति"],
  language: ["भाषा"],
  literature: ["साहित्य"],
  book: ["किताब", "पुस्तक"],
  library: ["पुस्तकालय"],
  startup: ["स्टार्टअप"],
  innovation: ["नवाचार", "आविष्कार"],
  science: ["विज्ञान"],
  technology: ["तकनीक", "टेक्नोलॉजी"],
  digital: ["डिजिटल"],
  internet: ["इंटरनेट"],
  village: ["गांव", "गाँव"],
  city: ["शहर"],
  woman: ["महिला", "नारी"],
  daughter: ["बेटी"],
  child: ["बच्चा", "बच्चे"],
  girl: ["बेटी", "लड़की"],
  health: ["स्वास्थ्य"],
  doctor: ["डॉक्टर"],
  medicine: ["दवा"],
  patient: ["मरीज"],
  tiger: ["बाघ"],
  cheetah: ["चीता"],
  bird: ["पक्षी", "पंछी"],
  animal: ["पशु", "जानवर"],
  elephant: ["हाथी"],
  lion: ["शेर"],
  gandhi: ["गांधी"],
  freedom: ["आजादी", "स्वतंत्रता"],
  independence: ["आजादी"],
  constitution: ["संविधान"],
  democracy: ["लोकतंत्र"],
  parliament: ["संसद"],
  letter: ["पत्र"],
  radio: ["रेडियो"],
  covid: ["कोरोना", "कोविड"],
  virus: ["वायरस"],
  vaccine: ["टीका", "वैक्सीन"],
  mask: ["मास्क"],
  millet: ["बाजरा", "मिलट्स"],
  food: ["खाना", "भोजन"],
  salt: ["नमक"],
  toy: ["खिलौना"],
  handloom: ["हथकरघा"],
  weaver: ["बुनकर"],
  craft: ["शिल्प", "हस्तशिल्प"],
  khadi: ["खादी"],
  tourism: ["पर्यटन"],
  guest: ["मेहमान", "अतिथि"],
  train: ["रेल", "रेलगाड़ी"],
  railway: ["रेलवे"],
  winter: ["सर्दी"],
  flood: ["बाढ़"],
  earthquake: ["भूकंप"],
  disaster: ["आपदा"],
  peace: ["शांति"],
  truth: ["सत्य"],
  hope: ["उम्मीद"],
  dream: ["सपना"],
  history: ["इतिहास"],
  youth: ["युवा", "नौजवान"],
  energy: ["ऊर्जा"],
  solar: ["सौर"],
  satellite: ["उपग्रह"],
  space: ["अंतरिक्ष"],
  election: ["चुनाव"],
  campaign: ["अभियान"],
  scheme: ["योजना"],
  bank: ["बैंक"],
  tribal: ["आदिवासी"],
  research: ["शोध"],
  birthday: ["जन्मदिन"],
  gift: ["उपहार"],
  song: ["गीत", "गाना"],
  music: ["संगीत"],
  art: ["कला"],
  film: ["फिल्म", "सिनेमा"],
  market: ["बाजार"],
  price: ["दाम"],
  war: ["युद्ध"],
  temple: ["मंदिर"],
  saint: ["संत"],
  faith: ["आस्था", "विश्वास"],
};

/** Reverse bridge: Devanagari word -> English stems. */
const BRIDGE_REV = (() => {
  const m = new Map<string, string[]>();
  for (const [en, devs] of Object.entries(BRIDGE)) {
    for (const d of devs) {
      const cur = m.get(d) || [];
      if (!cur.includes(en)) cur.push(en);
      m.set(d, cur);
    }
  }
  return m;
})();

/* ------------------------------------------------------------------ */
/* Unified tokenizer                                                   */
/* ------------------------------------------------------------------ */

export function tokenize(text: string, expand = true): string[] {
  const out: string[] = [];
  const norm = normalizeDev(text);

  // --- Devanagari tokens
  const devWords = norm.match(/[\u0900-\u097F]+/g) || [];
  for (const w of devWords) {
    if (w.length < 2 || HI_STOPWORDS.has(w)) continue;
    out.push(w);
    if (expand) {
      const rev = BRIDGE_REV.get(w);
      if (rev) for (const en of rev) out.push(en);
    }
  }

  // --- Latin tokens
  let t = text.toLowerCase().replace(/['’`]/g, "");
  for (const [re, rep] of COMPOUNDS) t = t.replace(re, rep);
  const raw = t.split(/[^a-z0-9]+/).filter((w) => w.length > 1 && w.length < 30);
  for (const w of raw) {
    const s = stem(w);
    if (s.length < 2 || STOPWORDS.has(s)) continue;
    out.push(s);
    if (expand) {
      const syn = SYNONYMS.get(s);
      if (syn) for (const x of syn) if (x !== s) out.push(x);
      const dev = BRIDGE[s];
      if (dev) for (const d of dev) out.push(d);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* BM25 index (built once at module load)                              */
/* ------------------------------------------------------------------ */

const K1 = 1.35;
const B = 0.7;
const TITLE_BOOST = 0.15;
const TITLE_BOOST_CAP = 3;

interface DocIndex {
  tf: Map<string, number>;
  len: number;
}

const N = CHUNKS.length;

const DOC_INDEX: DocIndex[] = (() => {
  const docs: DocIndex[] = [];
  for (const c of CHUNKS) {
    const tf = new Map<string, number>();
    const toks = tokenize(c.text);
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    docs.push({ tf, len: toks.length });
  }
  return docs;
})();

const TITLE_TOKENS: Set<string>[] = VIDEOS.map((v) =>
  new Set(tokenize(`${v.title} ${v.era} ${v.lang === "hi" ? "hindi" : ""}`, false))
);

const DF = (() => {
  const df = new Map<string, number>();
  for (const d of DOC_INDEX) for (const t of d.tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  return df;
})();

const AVGDL = N > 0 ? DOC_INDEX.reduce((a, d) => a + d.len, 0) / N : 1;

export function searchCorpus(query: string, limit = 8): Hit[] {
  if (!N || !query.trim()) return [];
  const qTokens = [...new Set(tokenize(query))];
  if (!qTokens.length) return [];

  const scores = new Map<number, number>();
  for (let i = 0; i < N; i++) {
    const doc = DOC_INDEX[i];
    let s = 0;
    for (const t of qTokens) {
      const tf = doc.tf.get(t);
      if (!tf) continue;
      const df = DF.get(t) || 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      s += (idf * tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * doc.len) / AVGDL));
    }
    if (s <= 0) continue;
    if (TITLE_TOKENS[CHUNKS[i].v]) {
      let overlap = 0;
      for (const t of qTokens) if (TITLE_TOKENS[CHUNKS[i].v].has(t)) overlap++;
      if (overlap > 0) s *= 1 + TITLE_BOOST * Math.min(TITLE_BOOST_CAP, overlap);
    }
    scores.set(i, s);
  }

  const ranked = [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, Math.max(1, limit));

  return ranked.map(([i, s]) => ({
    videoIndex: CHUNKS[i].v,
    t0: CHUNKS[i].t0,
    t1: CHUNKS[i].t1,
    text: CHUNKS[i].text,
    score: Math.round(s * 1000) / 1000,
  }));
}
