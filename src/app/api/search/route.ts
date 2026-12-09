import { NextRequest } from "next/server";
import { searchCorpus, VIDEOS } from "@/lib/corpus";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  const limit = Math.min(30, parseInt(req.nextUrl.searchParams.get("limit") || "12", 10) || 12);
  if (!q) return Response.json({ hits: [], query: "" });
  const hits = searchCorpus(q, limit).map((h) => {
    const v = VIDEOS[h.videoIndex];
    return {
      videoId: v.id,
      episode: v.episode,
      title: v.title,
      era: v.era,
      date: v.date,
      duration: v.duration,
      t0: h.t0,
      t1: h.t1,
      text: h.text,
      score: h.score,
      url: `https://www.youtube.com/watch?v=${v.id}&t=${Math.max(0, Math.floor(h.t0))}s`,
    };
  });
  return Response.json({ hits, query: q });
}
