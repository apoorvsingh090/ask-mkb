#!/usr/bin/env python3
"""Step 1 of the pipeline: enumerate the Mann Ki Baat playlist.

Dumps the full playlist listing (flat JSON) to data/playlist_raw.json using
yt-dlp, then derives the canonical episode list:
  - episode number parsed from titles ("137th Episode")
  - duplicates collapsed (keep the longest upload of the same episode)
  - episodes missing from the playlist reported (e.g. broadcast 139 was
    never uploaded to the source channel — a documented gap)

Usage:
    python pipeline/fetch_playlist.py                     # default playlist
    python pipeline/fetch_playlist.py --playlist <URL>
"""
import argparse
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
DEFAULT_PLAYLIST = "https://www.youtube.com/playlist?list=PLBG6UuYpOcTvg9ALz7cJelclMi1oc7TQp"


def load_or_dump(url, out_path):
    print(f"enumerating {url} …", flush=True)
    proc = subprocess.run(
        ["yt-dlp", "--dump-single-json", "--flat-playlist", "--no-warnings", url],
        capture_output=True, text=True, timeout=600)
    if proc.returncode != 0 or not proc.stdout.strip():
        print(proc.stderr[-800:], file=sys.stderr)
        sys.exit("yt-dlp failed — is the playlist URL correct?")
    data = json.loads(proc.stdout)
    entries = [e for e in (data.get("entries") or []) if e.get("id")]
    json.dump(data, open(out_path, "w"), ensure_ascii=False)
    return data, entries


def episode_of(title):
    m = re.search(r"(\d+)(?:st|nd|rd|th)\s*[Ee]pisode", title or "")
    return int(m.group(1)) if m else None


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--playlist", default=DEFAULT_PLAYLIST, help="playlist URL or id")
    args = ap.parse_args()

    url = args.playlist
    if url.startswith("PL") and "youtube.com" not in url:
        url = f"https://www.youtube.com/playlist?list={url}"

    os.makedirs(DATA, exist_ok=True)
    out_path = os.path.join(DATA, "playlist_raw.json")
    if os.path.exists(out_path):
        data = json.load(open(out_path))
        entries = [e for e in (data.get("entries") or []) if e.get("id")]
        print(f"using existing {out_path} ({len(entries)} entries) — delete it to re-fetch")
    else:
        data, entries = load_or_dump(url, out_path)

    by_ep, seen = {}, set()
    for e in entries:
        vid = e.get("id")
        if not vid or vid in seen:
            continue
        seen.add(vid)
        ep = episode_of(e.get("title") or "")
        rec = {
            "video_id": vid,
            "title": (e.get("title") or "").strip(),
            "episode": ep,
            "duration": e.get("duration"),
            "view_count": e.get("view_count"),
        }
        if ep is None:
            continue
        if ep not in by_ep or (rec["duration"] or 0) > (by_ep[ep]["duration"] or 0):
            by_ep[ep] = rec

    eps = sorted(by_ep.values(), key=lambda r: r["episode"])
    missing = sorted(set(range(1, max(by_ep) + 1)) - set(by_ep))
    dup = len(entries) - len(eps)
    print(f"OK: {len(entries)} playlist entries -> {len(eps)} unique episodes "
          f"({dup} duplicates collapsed)")
    if missing:
        print(f"episodes never uploaded to the playlist: {missing}")
        print("  (documented as a source gap — the corpus notes it in stats)")
    print(f"channel: {data.get('channel')} | playlist: {data.get('title')}")


if __name__ == "__main__":
    main()
