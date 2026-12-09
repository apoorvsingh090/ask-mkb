#!/usr/bin/env python3
"""Step 1 of the pipeline: enumerate every video on the channel.

Dumps the full channel listing (flat playlist JSON) to data/channel_raw.json
using yt-dlp. Resumable not needed — this is a single request (yt-dlp handles
pagination internally).

Usage:
    python pipeline/fetch_channel.py                       # default channel
    python pipeline/fetch_channel.py --channel <URL/handle>
"""
import argparse
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
DEFAULT_CHANNEL = "https://www.youtube.com/@lylemcdonaldisright"


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--channel", default=DEFAULT_CHANNEL, help="channel URL or @handle")
    ap.add_argument("--out", default=os.path.join(DATA, "channel_raw.json"))
    args = ap.parse_args()

    channel = args.channel
    if channel.startswith("@"):
        channel = f"https://www.youtube.com/{channel}"
    if "youtube.com" in channel and channel.rstrip("/").split("/")[-1] not in ("videos",):
        channel = channel.rstrip("/") + "/videos"

    os.makedirs(DATA, exist_ok=True)
    print(f"enumerating {channel} …", flush=True)
    cmd = [
        "yt-dlp",
        "--dump-single-json", "--flat-playlist",
        "--no-warnings",
        channel,
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0 or not proc.stdout.strip():
        print(proc.stderr[-800:], file=sys.stderr)
        sys.exit("yt-dlp failed — is the channel URL correct?")

    data = json.loads(proc.stdout)
    entries = [e for e in (data.get("entries") or []) if e.get("id")]
    with open(args.out, "w") as f:
        json.dump(data, f, ensure_ascii=False)
    print(f"OK: {len(entries)} videos -> {os.path.relpath(args.out, ROOT)}")
    print(f"channel: {data.get('channel')} | followers: {data.get('channel_follower_count')}")


if __name__ == "__main__":
    main()
