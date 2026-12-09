#!/usr/bin/env python3
"""Step 5 of the pipeline: extract verbatim lines for the landing ticker.

Scans the Devanagari transcripts for characteristic moments of the broadcast
(pattern-matched), trims each window to the quotable core, and writes the best
ones to src/data/quotes.json — real words, really said, really linked.

Usage:
    python pipeline/extract_quotes.py
"""
import glob
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TDIR = os.path.join(ROOT, "data", "transcripts")
OUT = os.path.join(ROOT, "src", "data", "quotes.json")

# characteristic moments of the broadcast register (Devanagari corpus)
PATTERNS = [
    ("greeting", r"प्यारे देशवासियों"),
    ("letters", r"आपके पत्र|पत्र मिले|पत्र पढ़|मुझे पत्र"),
    ("namaskar", r"नमस्कार"),
    ("gandhi", r"गांधी जी|बापू"),
    ("citizen_story", r"बताते हैं|सुनाते हैं|ऐसा ही एक"),
    ("festival", r"त्योहार|उत्सव"),
    ("wish", r"शुभकामनाएं|बहुत-बहुत बधाई"),
    ("new_energy", r"नई ऊर्जा"),
    ("culture", r"हमारी संस्कृति|संस्कृति की"),
    ("mkb_reflect", r"मन की बात"),
]


def windows(snips, span=40):
    out, i = [], 0
    while i < len(snips):
        t0 = snips[i]["t"]
        j, buf = i, []
        while j < len(snips) and snips[j]["t"] < t0 + span:
            buf.append(snips[j]["text"])
            j += 1
        out.append((t0, " ".join(buf).strip()))
        i = j if j > i else i + 1
    return out


def main():
    quotes, seen = [], set()
    for f in sorted(glob.glob(os.path.join(TDIR, "*.json"))):
        d = json.load(open(f))
        title = (d.get("title") or "").strip()
        vid = d["video_id"]
        snips = [s for s in d.get("snippets", []) if s.get("text")]
        for t0, text in windows(snips):
            if not (120 < len(text) < 1500):
                continue
            for label, pat in PATTERNS:
                m = re.search(pat, text)
                if not m:
                    continue
                start = max(0, m.start() - 80)
                end = min(len(text), m.end() + 150)
                frag = text[start:end]
                if start > 0:
                    sp = frag.find(" ")
                    if sp > 0:
                        frag = frag[sp + 1:]
                if end < len(text):
                    sp = frag.rfind(" ")
                    if sp > 0:
                        frag = frag[:sp]
                frag = re.sub(r"\s+", " ", frag).strip()
                key = vid + ":" + label
                if key in seen or len(frag) < 70:
                    continue
                # prefer lines with substance over one-word hits
                if len(re.findall(r"[\u0900-\u097F]", frag)) < 12:
                    continue
                seen.add(key)
                quotes.append({"videoId": vid, "title": title, "t": round(t0), "text": frag})
                break
        if len(quotes) >= 60:
            break

    quotes.sort(key=lambda q: len(q["text"]))
    picked = quotes[:24]
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(picked, open(OUT, "w"), ensure_ascii=False, indent=1)
    print(f"quotes: {len(picked)}")
    for q in picked[:6]:
        print(f"  [{q['title'][:36]}] {q['text'][:90]}")


if __name__ == "__main__":
    main()
