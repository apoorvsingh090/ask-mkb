#!/usr/bin/env python3
"""Step 4 of the pipeline: build the bilingual retrieval corpus.

Reads data/transcripts/*.json + data/pmonradio_episodes.json and writes
src/data/corpus.json containing:
  videos: episode metadata + full cleaned transcript timeline (Library reader)
  chunks: retrieval units (~50s windows, 12s overlap) with episode ref + start
  stats:  corpus statistics (episodes, hours, words, chunks, era breakdown)

The join: episodes <-> official PMOnRadio broadcasts, by date.
  Phase 1 — anchored episodes (month-year parsed from playlist titles,
    "…, September 2016") claim the unclaimed PMOnRadio card of that month:
    exact broadcast date + official audio.
  Phase 2 — leftover unanchored episodes take leftover cards order-preservingly
    (both sequences are strictly chronological): a card may only go to an
    episode that sits before the next anchored episode, so an unanchored
    episode can never steal a later anchor's card.

Every episode records how its date was found: date_match is
  "exact"   (anchor month matched a PMOnRadio card)
  "derived" (order-preserving elimination, phase 2)
  "month"   (title anchor, no PMOnRadio card for it — day unknown)
  null      (no evidence — displayed as "date unknown", never invented)

Usage:
    python pipeline/build_corpus.py
"""
import json
import os
import re
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
TDIR = os.path.join(DATA, "transcripts")
OUT = os.path.join(ROOT, "src", "data", "corpus.json")

CHUNK_SECONDS = 50
CHUNK_OVERLAP = 12
MONTHS = ("January|February|March|April|May|June|July|August|"
          "September|October|November|December")


def month_index(name):
    return MONTHS.split("|").index(name.title()) + 1


def clean_text(s):
    s = s.replace("\u00a0", " ")
    s = re.sub(r"\[(music|applause|laughter)\]", " ", s, flags=re.I)
    s = re.sub(r"\s+", " ", s)
    return s.strip()


# ---------------------------------------------------------------- load playlist

def load_playlist_episodes():
    d = json.load(open(os.path.join(DATA, "playlist_raw.json")))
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


# ---------------------------------------------------------------- the join

def join_dates_and_audio(episodes):
    """Attach date / date_match / audio_url to each episode record, in place."""
    cards = json.load(open(os.path.join(DATA, "pmonradio_episodes.json")))
    cards = [c for c in cards if c.get("date")]
    cards.sort(key=lambda c: c["date"])          # strictly chronological

    for e in episodes:                          # init
        e["date"] = None
        e["date_match"] = None
        e["audio_url"] = None
        e["_anchor"] = None

    # anchors: month-year parsed from the playlist title
    for e in episodes:
        m = re.search(rf"({MONTHS})\s*,?\s*(\d{{4}})", e["title"], re.I)
        if m:
            e["_anchor"] = (int(m.group(2)), month_index(m.group(1)))

    claimed = set()                             # card dates already used

    # ---- Phase 1: anchored episodes claim cards of their month
    for e in episodes:
        if not e["_anchor"]:
            continue
        y, m = e["_anchor"]
        ym = f"{y:04d}-{m:02d}"
        cand = next((c for c in cards
                     if c["date"][:7] == ym and c["date"] not in claimed), None)
        if cand:
            claimed.add(cand["date"])
            e["date"] = cand["date"]
            e["date_match"] = "exact"
            e["audio_url"] = cand.get("audio_url")
        else:
            e["date"] = f"{ym}-01"
            e["date_match"] = "month"

    # ---- Phase 2: order-preserving elimination for the rest
    # A leftover card may only go to an unanchored episode that sits strictly
    # BEFORE the next anchored episode (so it can never steal an anchor's card).
    left = [c for c in cards if c["date"] not in claimed]
    for e in episodes:
        if e["date"] is not None:
            continue
        # next anchored episode after e (anchors are chronological constraints)
        nxt = next((x for x in episodes
                    if x["episode"] > e["episode"] and x["_anchor"]), None)
        nxt_ym = (nxt["_anchor"][0], nxt["_anchor"][1]) if nxt else None
        pick = None
        for c in left:
            ym = (int(c["date"][:4]), int(c["date"][5:7]))
            if nxt_ym and ym > nxt_ym:
                break       # this card belongs after the next anchor — not ours
            # equality with the next anchor's month: allowed only if that month
            # has more than one leftover card (extra broadcasts that month);
            # otherwise reserve the first one for the anchor
            same_month = [x for x in left if x["date"][:7] == c["date"][:7]]
            if nxt_ym and ym == nxt_ym and same_month.index(c) == 0 \
                    and len(same_month) == 1:
                break
            pick = c
            break
        if pick:
            left.remove(pick)
            claimed.add(pick["date"])
            e["date"] = pick["date"]
            e["date_match"] = "derived"
            e["audio_url"] = pick.get("audio_url")

    for e in episodes:
        e.pop("_anchor", None)
    return episodes


# ---------------------------------------------------------------- main

def main():
    episodes = load_playlist_episodes()
    episodes = join_dates_and_audio(episodes)

    # episodes newer than the last dated one: bounded era label, no fake dates.
    # (the PMOnRadio archive lags; the 2026-era broadcasts get "after <year>"
    #  instead of a year we cannot verify from either source)
    dated = [e for e in episodes if e["date"]]
    _after_era, _after_ep = None, None
    if dated:
        last = max(dated, key=lambda e: (e["date"], e["episode"]))
        _after_era = f"after {last['date'][:4]}"
        _after_ep = last["episode"]

    # --- load transcripts
    trans = {}
    for fn in sorted(os.listdir(TDIR)):
        if not (fn.endswith(".json") or fn.endswith(".json.none")):
            continue
        vid = fn.split(".json")[0]
        d = json.load(open(os.path.join(TDIR, fn)))
        trans[vid] = d

    records = []
    total_words = 0
    total_secs = 0
    for e in episodes:
        vid = e["video_id"]
        d = trans.get(vid, {})
        snips = [s for s in d.get("snippets", []) if s.get("text")]
        merged = []
        for s in snips:
            txt = clean_text(s["text"])
            if not txt:
                continue
            if merged and txt == merged[-1]["text"]:
                continue  # rolling-caption duplicate
            merged.append({"t": float(s["t"]), "text": txt})
        full_words = sum(len(m["text"].split()) for m in merged)
        dur = e.get("duration") or (merged[-1]["t"] + 5 if merged else 0)
        total_words += full_words
        total_secs += dur
        lang = "hi" if (d.get("language") or "").startswith("hi") else "en"
        if e["date"]:
            era = e["date"][:4]
        elif _after_era and e["episode"] is not None and e["episode"] > _after_ep:
            # newer than the last dated episode and inside the harvest window:
            # bounded to the period after that year (never a fabricated year)
            era = _after_era
        else:
            era = "unknown"
        no_caps = bool(d.get("no_captions") or d.get("no_transcript")) or not merged
        records.append({
            "id": vid,
            "episode": e["episode"],
            "title": (e["title"] or "").strip(),
            "title_yt": (e["title"] or "").strip(),
            "url": f"https://www.youtube.com/watch?v={vid}",
            "duration": dur,
            "views": e.get("view_count"),
            "date": e["date"],
            "date_match": e["date_match"],
            "audio_url": e["audio_url"],
            "era": era,
            "lang": lang,
            "words": full_words,
            "source": d.get("source") or ("none" if no_caps else "auto"),
            "no_captions": no_caps,
            "merged": merged,
        })

    # newest first, THEN build chunk refs so indices stay valid
    records.sort(key=lambda x: (x["date"] or "0000", -(x["episode"] or 0)), reverse=True)

    videos, chunks = [], []
    for vidx, r in enumerate(records):
        merged = r.pop("merged")
        videos.append(r)
        start_i = 0
        while start_i < len(merged):
            t0 = merged[start_i]["t"]
            part, i = [], start_i
            while i < len(merged) and merged[i]["t"] < t0 + CHUNK_SECONDS:
                part.append(merged[i])
                i += 1
            text = clean_text(" ".join(p["text"] for p in part))
            wc = len(text.split())
            last_t = part[-1]["t"] if part else t0
            if wc >= 8:
                chunks.append({
                    "v": vidx, "t0": round(t0, 1), "t1": round(last_t + 4, 1),
                    "w": wc, "text": text,
                })
            if i >= len(merged):
                break
            advance_to = t0 + (CHUNK_SECONDS - CHUNK_OVERLAP)
            j = start_i
            while j < len(merged) and merged[j]["t"] < advance_to:
                j += 1
            start_i = max(j, start_i + 1)
        r["timeline"] = [[round(m["t"], 1), m["text"]] for m in merged]

    captioned = [v for v in videos if not v["no_captions"]]
    stats = {
        "episode_count": len(videos),
        "caption_count": len(captioned),
        "total_duration_sec": int(total_secs),
        "total_words": total_words,
        "chunk_count": len(chunks),
        "era_counts": dict(Counter(v["era"] for v in videos)),
        "hi_episodes": sum(1 for v in captioned if v["lang"] == "hi"),
        "en_episodes": sum(1 for v in captioned if v["lang"] == "en"),
        "audio_count": sum(1 for v in videos if v["audio_url"]),
        "earliest": min((v["date"] for v in videos if v.get("date")), default=None),
        "latest": max((v["date"] for v in videos if v.get("date")), default=None),
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump({"videos": videos, "chunks": chunks, "stats": stats},
              open(OUT, "w"), ensure_ascii=False)
    print(f"episodes: {len(videos)} | captioned: {len(captioned)} "
          f"(hi {stats['hi_episodes']}, en {stats['en_episodes']}) | "
          f"with official audio: {stats['audio_count']}")
    print(f"chunks: {len(chunks)} | words: {total_words:,} | "
          f"duration: {total_secs/3600:.1f}h | bytes: {os.path.getsize(OUT):,}")
    dm = Counter(v["date_match"] for v in videos)
    print("date provenance:", dict(dm))


if __name__ == "__main__":
    main()
