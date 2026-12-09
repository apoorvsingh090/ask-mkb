import { NextRequest } from "next/server";
import { VIDEOS } from "@/lib/corpus";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  const v = VIDEOS.find((x) => x.id === id);
  if (!v) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json({
    id: v.id,
    episode: v.episode,
    title: v.title,
    url: v.url,
    audio_url: v.audio_url || null,
    date: v.date,
    duration: v.duration,
    words: v.words,
    timeline: v.timeline,
  });
}
