#!/usr/bin/env python3
"""Step 3 of the pipeline: fetch every available transcript, both scripts.

Mann Ki Baat is broadcast in Hindi, so the dominant caption track is Hindi
auto-captions (Devanagari). A few episodes (notably the 2015 episode with
President Obama) carry English instead. This fetcher prefers the Hindi track
as the primary layer and falls back to English, so every episode lands in the
corpus in the script it was actually spoken in.

Fetch order per video:
  1. youtube-transcript-api (hi / hi_auto preferred, en as fallback)
  2. yt-dlp subtitle extraction (json3) for hi and en
  3. --notegpt: the NoteGPT API (used to build the committed corpus from a
     cloud host where YouTube blocks the transcript API; needs an anonymous
     cookie, see below)

Writes one JSON per episode to data/transcripts/<video_id>.json, or a
<video_id>.json.none marker when the video genuinely has no captions
(a known gap in the 2017–2019 uploads). Resumable: re-running continues.

Usage:
    python pipeline/fetch_transcripts.py [--delay 0.5] [--notegpt]
"""
import argparse
import json
import os
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
TDIR = os.path.join(DATA, "transcripts")
PLAYLIST = os.path.join(DATA, "playlist_raw.json")
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")


def load_episodes():
    if not os.path.exists(PLAYLIST):
        sys.exit("data/playlist_raw.json missing — run pipeline/fetch_playlist.py first")
    d = json.load(open(PLAYLIST))
    import re
    by_ep, seen = {}, set()
    for e in d.get("entries") or []:
        vid = e.get("id")
        if not vid or vid in seen:
            continue
        seen.add(vid)
        m = re.search(r"(\d+)(?:st|nd|rd|th)\s*[Ee]pisode", e.get("title") or "")
        ep = int(m.group(1)) if m else None
        if ep is None:
            continue
        rec = {
            "video_id": vid,
            "title": (e.get("title") or "").strip(),
            "episode": ep,
            "duration": e.get("duration"),
            "view_count": e.get("view_count"),
        }
        if ep not in by_ep or (rec["duration"] or 0) > (by_ep[ep]["duration"] or 0):
            by_ep[ep] = rec
    return sorted(by_ep.values(), key=lambda r: r["episode"])


# ---------------------------------------------------------------- youtube-transcript-api

def try_yta(vid):
    """youtube-transcript-api (v1.x). Returns (snippets, lang, source) or None."""
    from youtube_transcript_api import YouTubeTranscriptApi
    api = YouTubeTranscriptApi()
    listed = api.list(vid)
    hi = [t for t in listed if t.language_code in ("hi", "hi_auto") or t.language_code.startswith("hi")]
    en = [t for t in listed if t.language_code in ("en", "en_auto") or t.language_code.startswith("en")]
    candidates = hi or en
    if not candidates:
        return None
    manual = [t for t in candidates if not t.is_generated]
    pick = (manual or candidates)[0]
    fetched = api.fetch(vid, languages=[pick.language_code])
    snippets = [
        {"t": round(s.start, 2), "d": round(s.duration, 2), "text": s.text}
        for s in fetched
    ]
    lang = pick.language_code
    return snippets, lang, ("manual" if not pick.is_generated else "auto")


# ---------------------------------------------------------------- yt-dlp fallback

def try_ytdlp(vid):
    url = f"https://www.youtube.com/watch?v={vid}"
    try:
        subprocess.run(
            ["yt-dlp", "--skip-download", "--write-auto-subs", "--write-subs",
             "--sub-langs", "hi.*,en.*", "--sub-format", "json3",
             "-o", os.path.join(TDIR, f"{vid}_%(ext)s"),
             "--no-warnings", url],
            capture_output=True, text=True, timeout=180)
        for fname in os.listdir(TDIR):
            if fname.startswith(vid + ".") or fname.startswith(vid + "-"):
                if fname.endswith(".json3"):
                    path = os.path.join(TDIR, fname)
                    data = json.load(open(path))
                    snippets = []
                    for ev in data.get("events", []):
                        if "segs" not in ev:
                            continue
                        text = "".join(s.get("utf8", "") for s in ev["segs"]).strip()
                        if text:
                            snippets.append({
                                "t": round(ev.get("tStartMs", 0) / 1000, 2),
                                "d": round(ev.get("dDurationMs", 0) / 1000, 2),
                                "text": text,
                            })
                    os.remove(path)
                    if snippets:
                        lang = "hi" if fname.split(".")[1].startswith("hi") else "en"
                        return snippets, lang, "auto-ytdlp"
    except Exception:
        return None
    return None


# ---------------------------------------------------------------- NoteGPT fallback

def notegpt_get(vid, cookie, retries=2):
    import urllib.request
    url = f"https://notegpt.io/api/v2/video-transcript?platform=youtube&video_id={vid}"
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": UA,
                "Referer": "https://notegpt.io/youtube-transcript-generator",
                "Cookie": cookie, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=45) as r:
                return json.loads(r.read().decode())
        except Exception:
            if attempt >= retries:
                return {"error": "network"}
            time.sleep(2 + attempt * 2)


def tsec(hms):
    try:
        parts = [float(x) for x in str(hms).split(":")]
        while len(parts) < 3:
            parts.insert(0, 0)
        return parts[0] * 3600 + parts[1] * 60 + parts[2]
    except Exception:
        return 0.0


def notegpt_extract(data):
    """Return (snippets, lang) preferring hi/hi_auto then en/en_auto."""
    tr = (data.get("data") or {}).get("transcripts") or {}
    for keys, pref in ((("hi", "hi_auto"), "auto"), (("en", "en_auto"), "auto2")):
        for key in keys:
            subs = tr.get(key)
            if not subs:
                continue
            for sub in ("default", "custom", "auto"):
                segs = subs.get(sub)
                if segs:
                    snippets = [{"t": tsec(s.get("start", "0")),
                                 "d": max(0.0, tsec(s.get("end", "0")) - tsec(s.get("start", "0"))),
                                 "text": (s.get("text") or "").strip()}
                                for s in segs if (s.get("text") or "").strip()]
                    if snippets:
                        return snippets, key
    return None, None


def load_notegpt_cookie():
    """Read the anonymous NoteGPT cookie. Mint one by visiting
    https://notegpt.io/youtube-transcript-generator in a browser and copying the
    anonymous_user_id cookie, or export it from data/notegpt_cookie.txt."""
    for p in (os.path.join(DATA, "notegpt_cookie.txt"),
              os.path.join(os.path.expanduser("~"), ".notegpt_cookie")):
        if os.path.exists(p):
            c = open(p).read().strip()
            if c:
                return c
    sys.exit("--notegpt needs a cookie: save one as data/notegpt_cookie.txt "
             "(see pipeline/README.md)")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--delay", type=float, default=0.5)
    ap.add_argument("--retries", type=int, default=4)
    ap.add_argument("--notegpt", action="store_true",
                    help="use the NoteGPT API (for hosts YouTube blocks)")
    args = ap.parse_args()

    os.makedirs(TDIR, exist_ok=True)
    episodes = load_episodes()
    total = len(episodes)
    print(f"episodes: {total}", flush=True)
    cookie = load_notegpt_cookie() if args.notegpt else None

    ok = no_caps = 0
    fails = []
    for i, v in enumerate(episodes):
        vid = v["video_id"]
        out_path = os.path.join(TDIR, f"{vid}.json")
        if os.path.exists(out_path) or os.path.exists(out_path + ".none"):
            ok += 1
            continue

        result = None
        if args.notegpt:
            data = notegpt_get(vid, cookie)
            if data.get("code") == 100000:
                snippets, lang = notegpt_extract(data)
                if snippets:
                    result = (snippets, lang, "notegpt")
        else:
            for attempt in range(args.retries):
                try:
                    result = try_yta(vid)
                    break
                except Exception as e:
                    err = str(e)
                    if "no transcript" in err.lower() or "could not find" in err.lower() \
                            or "NotTranslatable" in err or "NoTranscriptFound" in err:
                        break
                    time.sleep(2 + attempt * 2)
            if result is None:
                result = try_ytdlp(vid)

        if result is not None:
            snippets, lang, source = result
            payload = dict(v)
            payload.update({
                "language": lang,
                "source": source,
                "snippets": snippets,
            })
            json.dump(payload, open(out_path, "w"), ensure_ascii=False)
            ok += 1
            print(f"[{i+1}/{total}] OK   ep{v['episode']:>3} {vid} {lang} "
                  f"{len(snippets)} segs :: {v['title'][:45]}", flush=True)
        else:
            no_caps += 1
            json.dump({"video_id": vid, "title": v["title"], "episode": v["episode"],
                        "no_captions": True},
                      open(out_path + ".none", "w"))
            print(f"[{i+1}/{total}] NONE ep{v['episode']:>3} {vid} :: {v['title'][:45]}",
                  flush=True)
        time.sleep(args.delay)

    print(f"\nDONE ok={ok} no_captions={no_caps} total={total}")
    if fails:
        json.dump(fails, open(os.path.join(DATA, "fetch_fails.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
