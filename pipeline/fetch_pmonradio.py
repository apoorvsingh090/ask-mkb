#!/usr/bin/env python3
"""Step 2 of the pipeline (new in ask-mkb): harvest the PMOnRadio archive.

The official radio archive at https://pmonradio.nic.in/archives.html lists every
broadcast as a card in per-year accordion panels. Clicking a card POSTs to a
classic ASP endpoint (pcvideocode.asp) that returns a player iframe pointing at
the official NIC webcast audio for that episode.

This script:
  1. downloads archives.html
  2. parses the cards (div id, part label, broadcast date) per panel
  3. POSTs to pcvideocode.asp for each card and extracts the official audio URL
  4. writes data/pmonradio_episodes.json

build_corpus.py then joins episodes <-> official audio by broadcast date.

Usage:
    python pipeline/fetch_pmonradio.py
"""
import base64
import json
import os
import re
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(DATA, "pmonradio_episodes.json")
ARCHIVES_URL = "https://pmonradio.nic.in/archives.html"
BASE = "https://pmonradio.nic.in/"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")

MONTHS = ("January|February|March|April|May|June|July|August|"
          "September|October|November|December")


def fetch_archives():
    req = urllib.request.Request(ARCHIVES_URL, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", errors="replace")


def parse_cards(html):
    """Per-year accordion panels -> flat card list with parsed dates."""
    sections = re.split(
        r"मन की बात</font><font[^>]*> / Mann Ki Baat - (\d{4})", html)
    cards = []
    for i in range(1, len(sections), 2):
        year = int(sections[i])
        body = sections[i + 1] if i + 1 < len(sections) else ""
        found = re.findall(
            r"hideallexcept\('div(\d+)'\).*?<center>(.*?)</center>", body, re.S)
        for div, label in found:
            label_clean = re.sub(r"<[^>]+>", "", label).strip()
            label_clean = re.sub(r"\s+", " ", label_clean)
            m = re.match(r"Part-(\d+),\s*(.+)$", label_clean)
            part = int(m.group(1)) if m else None
            date_str = (m.group(2).strip() if m else label_clean)
            ds = re.sub(r"(\d)(st|nd|rd|th)", r"\1", date_str)  # 28th -> 28
            dm = re.match(rf"(\d{{1,2}}) ({MONTHS}) (\d{{4}})", ds)
            iso = None
            if dm:
                month_num = (MONTHS.split("|").index(dm.group(2)) + 1)
                iso = f"{dm.group(3)}-{month_num:02d}-{int(dm.group(1)):02d}"
            cards.append({
                "div": int(div), "panel_year": year, "part": part,
                "date_label": ds, "date": iso,
            })
    return cards


def fetch_audio(div):
    """POST to the ASP endpoint -> parse the player iframe -> official audio URL."""
    idb = base64.b64encode(f"div{div}".encode()).decode()
    url = f"{BASE}pcvideocode.asp?id={idb}"
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Content-Length": "0",
        "Referer": ARCHIVES_URL,
    })
    req.get_method = lambda: "POST"
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                body = r.read().decode("utf-8", errors="replace")
            m = re.search(r"hlsurl=([^&\"']+)", body)
            if m:
                audio = m.group(1)
                if audio.startswith("//"):
                    audio = "https:" + audio
                return audio
            return None
        except Exception:
            if attempt == 2:
                return None
            time.sleep(1.5)


def main():
    html = fetch_archives()
    cards = parse_cards(html)
    print(f"cards parsed: {len(cards)}", flush=True)
    out = []
    for i, c in enumerate(cards):
        audio = fetch_audio(c["div"])
        out.append({**c, "audio_url": audio})
        if (i + 1) % 20 == 0:
            print(f"  [{i+1}/{len(cards)}]", flush=True)
        time.sleep(0.25)
    json.dump(out, open(OUT, "w"), ensure_ascii=False, indent=1)
    ok = sum(1 for c in out if c["audio_url"])
    dated = sum(1 for c in out if c["date"])
    print(f"DONE {ok}/{len(out)} with official audio, {dated} with parsed dates -> {OUT}")


if __name__ == "__main__":
    main()
