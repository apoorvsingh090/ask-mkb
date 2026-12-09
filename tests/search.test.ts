import { describe, it, expect } from "vitest";
import { searchCorpus, VIDEOS, CHUNKS, fmtTime, ytLink, tokenize } from "@/lib/corpus";

describe("corpus integrity", () => {
  it("loads the harvested archive", () => {
    expect(VIDEOS.length).toBeGreaterThanOrEqual(100);
    expect(CHUNKS.length).toBeGreaterThanOrEqual(3000);
    for (const v of VIDEOS) {
      expect(v.id).toMatch(/^[\w-]{6,}$/);
      expect(v.title.length).toBeGreaterThan(0);
      expect(typeof v.episode).toMatch(/number|null/);
    }
  });

  it("every chunk references a valid episode", () => {
    for (const c of CHUNKS) {
      expect(c.v).toBeGreaterThanOrEqual(0);
      expect(c.v).toBeLessThan(VIDEOS.length);
      expect(c.text.length).toBeGreaterThan(0);
    }
  });

  it("join attached official audio to most episodes", () => {
    const withAudio = VIDEOS.filter((v) => v.audio_url).length;
    expect(withAudio).toBeGreaterThanOrEqual(100);
  });
});

describe("tokenizer (both scripts)", () => {
  it("stemms and unifies English plurals", () => {
    const t = (s: string) => tokenize(s, false);
    expect(t("exams")[0]).toBe(t("exam")[0]);
    expect(t("letters")[0]).toBe(t("letter")[0]);
  });

  it("drops English stopwords", () => {
    const toks = tokenize("the and of really basically", false);
    expect(toks).toHaveLength(0);
  });

  it("drops Hindi stopwords but keeps content words", () => {
    const toks = tokenize("यह और का की में भी है", false);
    expect(toks).toHaveLength(0);
    expect(tokenize("स्वच्छता अभियान", false)).toContain("स्वच्छता");
  });

  it("folds nukta variants (ज़ -> ज)", () => {
    const a = tokenize("ज़रूरी बात", false);
    const b = tokenize("जरूरी बात", false);
    expect(a).toEqual(b);
  });

  it("bridges English to Devanagari and back", () => {
    // English query gains the Devanagari theme token
    const en = tokenize("cleanliness", true);
    expect(en).toContain("स्वच्छता");
    // Devanagari query gains the English theme token
    const hi = tokenize("परीक्षा का डालता है दबाव", true);
    expect(hi).toContain("exam");
  });
});

describe("searchCorpus (bilingual retrieval)", () => {
  it("returns ranked, well-formed hits", () => {
    const hits = searchCorpus("what has been said about exam stress", 8);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThanOrEqual(8);
    const scores = hits.map((h) => h.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    for (const h of hits) {
      expect(h.text.length).toBeGreaterThan(0);
      expect(VIDEOS[h.videoIndex]).toBeTruthy();
    }
  });

  it("finds Hindi passages for an English query (the bridge)", () => {
    const hits = searchCorpus("cleanliness", 10);
    expect(hits.length).toBeGreaterThan(0);
    const joined = hits.map((h) => h.text).join(" ");
    expect(/स्वच्छता|स्वच्छ/.test(joined)).toBe(true);
  });

  it("finds passages for a Hindi query (native Devanagari)", () => {
    const hits = searchCorpus("परीक्षा का डर", 10);
    expect(hits.length).toBeGreaterThan(0);
    const joined = hits.map((h) => h.text).join(" ");
    expect(/परीक्षा/.test(joined)).toBe(true);
  });

  it("finds English-passaged content for Hindi queries (reverse bridge)", () => {
    const hits = searchCorpus("स्वच्छता", 10);
    expect(hits.length).toBeGreaterThan(0);
  });

  it("returns empty for stopword-only queries in either script", () => {
    expect(searchCorpus("the of and")).toHaveLength(0);
    expect(searchCorpus("यह और का है")).toHaveLength(0);
    expect(searchCorpus("")).toHaveLength(0);
  });
});

describe("helpers", () => {
  it("formats timestamps", () => {
    expect(fmtTime(0)).toBe("0:00");
    expect(fmtTime(65)).toBe("1:05");
    expect(fmtTime(3671)).toBe("1:01:11");
  });

  it("deep-links to the exact second on YouTube", () => {
    expect(ytLink("abc123", 42)).toBe("https://www.youtube.com/watch?v=abc123&t=42s");
    expect(ytLink("abc123", -5)).toBe("https://www.youtube.com/watch?v=abc123&t=0s");
  });
});
