import { describe, it, expect } from "vitest";
import {
  retrievalQuery,
  buildSources,
  buildSystemPrompt,
  buildExtractAnswer,
  type MkbMode,
} from "@/lib/mkb";
import { searchCorpus } from "@/lib/corpus";

const hits = () => searchCorpus("what has been said about exam stress", 4);

describe("retrievalQuery", () => {
  it("uses the last user message", () => {
    const msgs = [
      { role: "user", content: "swachhta par batao" },
      { role: "assistant", content: "..." },
      { role: "user", content: "परीक्षा के डर पर क्या कहा?" },
    ];
    expect(retrievalQuery(msgs)).toContain("परीक्षा");
  });

  it("folds in earlier user turns for follow-up context", () => {
    const msgs = [
      { role: "user", content: "tell me about farmers" },
      { role: "assistant", content: "..." },
      { role: "user", content: "what about water conservation?" },
    ];
    expect(retrievalQuery(msgs)).toContain("farmers");
  });
});

describe("buildSources", () => {
  it("numbers sources and deep-links each one", () => {
    const sources = buildSources(hits());
    expect(sources.length).toBeGreaterThan(0);
    sources.forEach((s, i) => {
      expect(s.n).toBe(i + 1);
      expect(s.url).toMatch(
        `https://www.youtube.com/watch?v=${s.videoId}&t=${Math.floor(s.t0)}s`
      );
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.text.length).toBeGreaterThan(0);
    });
  });
});

describe("buildSystemPrompt", () => {
  const sources = buildSources(hits());

  it("contains the persona, hard rules and passages (full mode)", () => {
    const p = buildSystemPrompt(sources, "full");
    expect(p).toContain("Mann Ki Baat");
    expect(p).toContain("story first, meaning second");
    expect(p).toContain("Never invent names");
    expect(p).toContain("[1]");
    expect(p).toContain("Passages from the broadcasts");
  });

  it("clean mode strips the voice but keeps the grounding", () => {
    const p = buildSystemPrompt(sources, "clean");
    expect(p).toContain("plain brief mode");
    expect(p).toContain("Never invent names");
    expect(p).not.toContain("Warm, direct address");
  });

  it("includes every source passage", () => {
    const p = buildSystemPrompt(sources, "full");
    for (const s of sources) {
      expect(p).toContain(`[${s.n}] «${s.title}»`);
    }
  });
});

describe("buildExtractAnswer (zero-LLM fallback)", () => {
  const sources = buildSources(hits());

  it("still returns the receipts with citations", () => {
    const a = buildExtractAnswer("exams?", sources, "full");
    expect(a).toContain("[1]");
    expect(a).toContain("In short");
    expect(a).toContain("No language model");
  });

  it("answers a Hindi question with the Hindi fallback text", () => {
    const a = buildExtractAnswer("परीक्षा?", sources, "full");
    expect(/[\u0900-\u097F]/.test(a)).toBe(true);
  });

  it("handles empty retrieval honestly", () => {
    const a = buildExtractAnswer("xyzzy?", [], "clean" as MkbMode);
    expect(a.toLowerCase()).toContain("no passages");
  });
});
