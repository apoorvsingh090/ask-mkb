# The data pipeline

Five scripts, in order, turn the Mann Ki Baat sources into the
`src/data/corpus.json` + `src/data/quotes.json` that power the app.
The repository already ships fully harvested (December 2026), so you only
need this pipeline to re-harvest, refresh, or extend the archive.

```
pip install -r pipeline/requirements.txt

python pipeline/fetch_playlist.py      # 1. enumerate the playlist   -> data/playlist_raw.json
python pipeline/fetch_pmonradio.py     # 2. official archive         -> data/pmonradio_episodes.json
python pipeline/fetch_transcripts.py   # 3. all caption tracks       -> data/transcripts/*.json
python pipeline/build_corpus.py        # 4. join + chunk + index     -> src/data/corpus.json
python pipeline/extract_quotes.py      # 5. ticker quotes            -> src/data/quotes.json
```

Then restart the app — the corpus is loaded at module init.

## Sources

| Source | What it gives | Script |
| --- | --- | --- |
| [The official playlist](https://www.youtube.com/playlist?list=PLBG6UuYpOcTvg9ALz7cJelclMi1oc7TQp) (Narendra Modi channel) | 139 episodes: ids, titles (with month-year anchors), durations, views — and caption tracks | `fetch_playlist.py`, `fetch_transcripts.py` |
| [PMOnRadio archives](https://pmonradio.nic.in/archives.html) (official radio archive) | 129 broadcast dates + the official NIC webcast audio URL per episode | `fetch_pmonradio.py` |

Neither source is sufficient alone: YouTube has captions but unreliable
dates; PMOnRadio has authoritative dates and audio but no text. The corpus
is the join of the two.

## What each step does

| Script | Output | Notes |
| --- | --- | --- |
| `fetch_playlist.py` | `data/playlist_raw.json` | Single yt-dlp flat-playlist dump. Parses episode numbers from titles, collapses duplicates (the playlist double-lists episode 111), and reports episodes never uploaded (broadcast 139 is not on the playlist — a documented source gap). `--playlist` accepts any playlist URL/id, so you can rebuild around a different series. |
| `fetch_pmonradio.py` | `data/pmonradio_episodes.json` | Parses the accordion cards on archives.html, then POSTs to the site's ASP endpoint per card to get the official player iframe and its audio URL. 129/129 episodes resolved. |
| `fetch_transcripts.py` | `data/transcripts/<id>.json` | Prefers the Hindi caption track (the broadcasts are in Hindi), falls back to English; youtube-transcript-api first, yt-dlp as fallback, `--notegpt` as a third path for hosts YouTube blocks (see below). Episodes with no captions at all get a `.none` marker — a known gap concentrated in the 2017–2019 uploads. |
| `build_corpus.py` | `src/data/corpus.json` | The join (see below), caption dedup, ~50s/12s-overlap chunking, stats. |
| `extract_quotes.py` | `src/data/quotes.json` | Pattern-matches characteristic moments in the Devanagari transcripts for the landing ticker. Every quote is verbatim and deep-links to the moment it was said. |

## The join

Episodes ↔ official broadcasts, matched by date, in two phases:

1. **Anchored episodes** — many playlist titles carry the month
   ("PM Modi's Mann Ki Baat, September 2016"). An anchored episode claims the
   unclaimed PMOnRadio card of that month: exact broadcast date + official
   audio. `date_match: "exact"`.
2. **The rest** — leftover episodes take leftover cards *order-preservingly*
   (both sequences are strictly chronological; an episode can never steal a
   later anchor's card). `date_match: "derived"`.

Nothing is ever invented: an episode with no evidence keeps `date: null` and
shows "date unknown". Every episode carries its `date_match` provenance in
the corpus, and episodes newer than the last dated broadcast get the era
label `after <year>` rather than a fabricated year.

## Transcript JSON schema

```json
{
  "video_id": "-FuVIwO2PwQ",
  "title": "PM Modi's first address to the Nation on Radio - 'Mann Ki Baat'",
  "episode": 1,
  "duration": 832,
  "view_count": 260000,
  "language": "hi_auto",
  "source": "notegpt",
  "snippets": [
    { "t": 1.0, "d": 4.0, "text": "…" }
  ]
}
```

`t`/`d` are start/duration in seconds. `language` is `hi`/`hi_auto` for the
Devanagari track or `en`/`en_auto` when the episode's only track is English
(the 2015 episode with President Obama, and the newest broadcasts).

## Corpus JSON schema (`src/data/corpus.json`)

```json
{
  "videos": [{
    "id": "…", "episode": 5, "title": "…", "url": "…",
    "duration": 1486, "views": 120000, "date": "2015-02-22",
    "date_match": "derived", "audio_url": "https://playhls.media.nic.in/….mp3",
    "era": "2015", "lang": "hi", "words": 3910, "source": "notegpt",
    "timeline": [[1.0, "…"], …]
  }],
  "chunks": [{ "v": 0, "t0": 1.0, "t1": 55.0, "w": 132, "text": "…" }],
  "stats": { "episode_count": 139, "caption_count": 104, … }
}
```

`chunks[].v` indexes into `videos` — the indirection that lets the retrieval
engine resolve any passage to its episode, timestamp, YouTube deep-link and
official audio at query time.

## The NoteGPT fallback (for cloud hosts)

YouTube's transcript API refuses requests from most datacenter IPs. If
`fetch_transcripts.py` returns nothing but errors, run:

```bash
# 1. open https://notegpt.io/youtube-transcript-generator in a browser
# 2. copy the anonymous_user_id cookie
# 3. save it:
echo 'anonymous_user_id=<paste>' > data/notegpt_cookie.txt
python pipeline/fetch_transcripts.py --notegpt
```

That is the path the committed corpus was harvested with. From a residential
IP the normal fetcher works directly.

## Re-harvesting etiquette

The pipeline is deliberately polite: sequential requests, delays between
episodes, backoff on failures, full resumability. Don't crank `--delay` to
zero and don't parallelize — there is no reason to hammer caption endpoints
for a series that broadcasts once a month.
