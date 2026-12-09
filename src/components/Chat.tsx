"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MkbProse } from "./Markdownish";
import {
  SourcesPanel,
  scrollToSource,
  useStats,
  StatsStrip,
  type Source,
} from "./Sources";

interface Msg {
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
}

interface Quote {
  videoId: string;
  title: string;
  t: number;
  text: string;
}

type Mode = "full" | "clean";

const SUGGESTIONS: { q: string; tag: string; deva?: boolean }[] = [
  { q: "What has been said about exam stress and students?", tag: "EXAMS" },
  { q: "परीक्षा का डर और उससे निपटने पर क्या कहा गया है?", tag: "परीक्षा · हिंदी", deva: true },
  { q: "What has been said about water conservation?", tag: "WATER" },
  { q: "स्वच्छता पर क्या कहा गया है?", tag: "स्वच्छता", deva: true },
  { q: "The episode with President Obama — what was said?", tag: "THE OBAMA EPISODE" },
  { q: "What has been said about farmers and agriculture?", tag: "FARMERS" },
  { q: "खेल और खिलाड़ियों पर क्या बात कही गई है?", tag: "खेल", deva: true },
  { q: "What has been said about startups and innovation?", tag: "STARTUPS" },
];

const STATUS_LINES = [
  "retrieving passages…",
  "scanning the broadcast archive…",
  "cross-referencing both scripts…",
  "checking what was actually said…",
  "assembling the answer…",
];

const STORAGE_KEY = "mkb-chat-v1";

export default function Chat({ quotes }: { quotes: Quote[] }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<Mode>("full");
  const [busy, setBusy] = useState(false);
  const [statusIdx, setStatusIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bootstrapped = useRef(false);
  const searchParams = useSearchParams();
  const started = messages.length > 0;
  const stats = useStats();

  // restore conversation
  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const msgs = JSON.parse(saved);
        if (Array.isArray(msgs) && msgs.length) setMessages(msgs);
      }
    } catch {}
    const q = searchParams.get("q");
    if (q) {
      setInput(q);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!messages.length) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {}
  }, [messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setStatusIdx((i) => (i + 1) % STATUS_LINES.length), 1400);
    return () => clearInterval(t);
  }, [busy]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.min(140, el.scrollHeight) + "px";
  }, [input]);

  // "/" focuses input
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement !== inputRef.current) {
        const tag = (document.activeElement?.tagName || "").toLowerCase();
        if (tag !== "input" && tag !== "textarea") {
          e.preventDefault();
          inputRef.current?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function send(question?: string) {
    const q = (question ?? input).trim();
    if (!q || busy) return;
    setInput("");
    setError(null);
    const history = [...messages, { role: "user" as const, content: q }];
    setMessages(history);
    setBusy(true);

    let answer = "";
    let sources: Source[] = [];
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: history, mode }),
      });
      if (!res.ok || !res.body) {
        const detail = await res.json().catch(() => null);
        if (typeof detail?.error === "string") throw new Error(detail.error);
        const retryAfter = res.headers.get("retry-after");
        throw new Error(
          res.status === 429
            ? `Rate limited${retryAfter ? ` — retry in ${retryAfter}s` : ""}`
            : `server error ${res.status}`
        );
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let streamDone = false;
      while (!streamDone) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() || "";
        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith("data:")) continue;
          let evt: any;
          try {
            evt = JSON.parse(line.slice(5).trim());
          } catch {
            continue;
          }
          if (evt.type === "sources") {
            sources = evt.sources || [];
            setMessages((prev) => {
              const next = [...prev];
              next[next.length - 1] = { ...next[next.length - 1], sources };
              return next;
            });
          } else if (evt.type === "delta") {
            answer += evt.text;
            setMessages((prev) => {
              const next = [...prev];
              if (next[next.length - 1]?.role === "assistant") {
                next[next.length - 1] = { ...next[next.length - 1], content: answer };
              } else {
                next.push({ role: "assistant", content: answer, sources });
              }
              return next;
            });
          } else if (evt.type === "done") {
            streamDone = true;
          } else if (evt.type === "error") {
            throw new Error(evt.message || "stream error");
          }
        }
      }
      if (!answer.trim()) throw new Error("empty response — try again");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "something broke";
      setError(msg);
      setMessages((prev) => prev.filter((m) => m.role !== "assistant" || m.content.trim()));
    } finally {
      setBusy(false);
    }
  }

  function copyAnswer(i: number, text: string, srcs?: Source[]) {
    const srcLines = (srcs || [])
      .map((s) => `[${s.n}] ${s.title} — ${s.url}`)
      .join("\n");
    navigator.clipboard
      .writeText(srcLines ? `${text}\n\nSources:\n${srcLines}` : text)
      .then(() => {
        setCopied(i);
        setTimeout(() => setCopied(null), 1500);
      })
      .catch(() => {});
  }

  const landing = !started;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6">
      {landing ? (
        <div className="pt-14 sm:pt-20 pb-10 rise">
          <div className="mono text-[10.5px] tracking-[0.22em] text-[#ff9933] mb-5">
            EVERY EPISODE. EVERY WORD. EVERY TIMESTAMP.
          </div>
          <h1 className="text-white">
            <span className="deva block text-[clamp(2.6rem,9vw,5.5rem)] font-bold leading-[1.05] tracking-tight">
              मन की बात
            </span>
            <span className="display block text-[clamp(2.6rem,9vw,5.5rem)] mt-1">
              Ask the Archive<span className="text-[#ff9933]">.</span>
            </span>
          </h1>
          <p className="mt-6 max-w-2xl text-[15.5px] leading-relaxed text-[#9b9a95]">
            The complete <span className="text-[#e9e7e2] font-medium">Mann Ki Baat</span>{" "}
            radio archive — every broadcast from October 2014 to today, transcribed
            and indexed in <span className="text-[#e9e7e2] font-medium">both scripts</span> —
            wired into an agent that answers{" "}
            <span className="text-[#e9e7e2] font-medium">the way the address answers</span>:
            story first, meaning second, always with citations you can verify to the
            exact second.
          </p>

          {quotes.length > 0 && (
            <div className="mt-8 border-y border-[#1e1f22] py-3 overflow-hidden">
              <div className="flex items-center gap-3 mb-2">
                <span className="mono text-[9px] tracking-[0.18em] text-[#6b6a66] shrink-0">
                  VERBATIM, FROM THE BROADCASTS
                </span>
                <span className="h-px flex-1 bg-[#1e1f22]" />
              </div>
              <div className="flex gap-10 ticker whitespace-nowrap w-max">
                {[...quotes, ...quotes].map((q, i) => (
                  <a
                    key={i}
                    href={`https://www.youtube.com/watch?v=${q.videoId}&t=${Math.floor(q.t)}s`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[13px] text-[#b8b6b1] hover:text-white transition-colors deva"
                    title={q.title}
                  >
                    <span className="text-[#ff9933] mr-1.5">“</span>
                    {q.text.length > 130 ? q.text.slice(0, 130) + "…" : q.text}
                    <span className="text-[#ff9933] ml-1.5">”</span>
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="mt-8">
            <StatsStrip stats={stats} />
          </div>
          <div className="mt-9">
            <div className="mono text-[10px] tracking-[0.18em] text-[#6b6a66] mb-3">
              START WITH A QUESTION — या अपना सवाल लिखिए
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s.q}
                  onClick={() => send(s.q)}
                  className={`text-left rounded-lg border border-[#26272b] bg-[#0e0e10] px-4 py-3 card-hover group ${
                    s.deva ? "deva" : ""
                  }`}
                >
                  <span className="mono text-[9px] tracking-[0.14em] text-[#ff9933] group-hover:text-[#ffc38c]">
                    {s.tag}
                  </span>
                  <span
                    className={`block text-[13.5px] text-[#cfcdc7] group-hover:text-white mt-1 leading-snug ${
                      s.deva ? "leading-[1.8]" : ""
                    }`}
                  >
                    {s.q}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {started ? (
        <div className="pt-8 pb-40 space-y-8">
          {messages.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="flex justify-end rise">
                <div
                  className={`max-w-[85%] rounded-2xl rounded-br-md bg-[#1c1d20] border border-[#2a2b30] px-4 py-2.5 text-[14.5px] text-[#e9e7e2] leading-relaxed ${
                    /[\u0900-\u097F]/.test(m.content) ? "deva" : ""
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ) : (
              <div key={i} className="rise">
                <div className="flex items-center gap-2.5 mb-3">
                  <span className="w-7 h-7 grid place-items-center bg-[#ff9933] text-[#1a1206] deva text-[15px] font-bold rounded-sm shrink-0">
                    मन
                  </span>
                  <span className="deva text-[15px] font-semibold text-[#f4f2ee] tracking-wide">
                    मन की बात
                  </span>
                  <span className="mono text-[9px] text-[#6b6a66] border border-[#26272b] rounded px-1.5 py-0.5">
                    {mode === "full" ? "FULL ADDRESS" : "PLAIN BRIEF"}
                  </span>
                  {m.sources && m.sources.length > 0 && (
                    <span className="mono text-[9px] text-[#6b6a66]">
                      · {m.sources.length} sources
                    </span>
                  )}
                  {!busy && i === messages.length - 1 && (
                    <button
                      onClick={() => copyAnswer(i, m.content, m.sources)}
                      className="mono text-[9px] text-[#6b6a66] hover:text-[#ff9933] border border-[#26272b] rounded px-1.5 py-0.5 transition-colors ml-auto"
                    >
                      {copied === i ? "COPIED ✓" : "COPY + SOURCES"}
                    </button>
                  )}
                </div>
                <div className="pl-0 sm:pl-[38px]">
                  <div className="border-l-2 border-[#ff9933] pl-4 sm:pl-5">
                    <MkbProse
                      text={m.content}
                      caret={busy && i === messages.length - 1}
                      onCite={(n) => scrollToSource(n, `ans-${i}`)}
                    />
                    {!busy && i === messages.length - 1 && m.sources && (
                      <SourcesPanel sources={m.sources} prefixId={`ans-${i}`} />
                    )}
                  </div>
                </div>
              </div>
            )
          )}
          {busy && !messages[messages.length - 1]?.content && (
            <div className="rise">
              <div className="flex items-center gap-2.5 mb-3">
                <span className="w-7 h-7 grid place-items-center bg-[#ff9933] text-[#1a1206] deva text-[15px] font-bold rounded-sm shrink-0">
                  मन
                </span>
                <span className="deva text-[15px] font-semibold text-[#f4f2ee] tracking-wide">
                  मन की बात
                </span>
              </div>
              <div className="pl-0 sm:pl-[38px]">
                <div className="border-l-2 border-[#ff993344] pl-4 sm:pl-5">
                  <div className="mono text-[11.5px] text-[#9b9a95] caret">
                    {STATUS_LINES[statusIdx]}
                  </div>
                </div>
              </div>
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-[#a36b1f] bg-[#1a1508] px-4 py-3 text-[13px] text-[#ffc38c]">
              The broadcast dropped for a moment ({error}).{" "}
              <button className="underline" onClick={() => send()}>
                Ask again
              </button>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      ) : null}

      {/* input dock */}
      <div className={landing ? "mt-10" : "fixed bottom-0 left-0 right-0 z-40"}>
        {started && (
          <div className="h-14 bg-gradient-to-t from-[#0a0a0b] via-[#0a0a0bdd] to-transparent pointer-events-none" />
        )}
        <div className={started ? "bg-[#0a0a0bf2] backdrop-blur-md hairline" : ""}>
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3">
            <div className="flex items-end gap-2 rounded-xl border border-[#33353a] bg-[#131315] focus-within:border-[#ff9933] transition-colors p-2">
              <textarea
                ref={inputRef}
                maxLength={2000}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                placeholder={
                  started
                    ? "Follow up — जारी रखें, citations बने रहेंगे…"
                    : "Ask about exams, water, farmers, startups… / परीक्षा, जल, किसान पर पूछिए (press / to focus)"
                }
                className="flex-1 bg-transparent resize-none outline-none text-[14.5px] leading-[1.8] text-[#e9e7e2] placeholder:text-[#5c5b58] px-2 py-1.5 max-h-[140px] deva"
              />
              <div className="flex items-center gap-2 pb-0.5">
                {started && (
                  <button
                    onClick={() => {
                      setMessages([]);
                      setError(null);
                      localStorage.removeItem(STORAGE_KEY);
                    }}
                    title="Clear conversation"
                    className="mono text-[9.5px] tracking-[0.1em] px-2 py-1.5 rounded-md border border-[#26272b] text-[#9b9a95] hover:text-white hover:border-[#33353a] transition-colors whitespace-nowrap"
                  >
                    ✕ RESET
                  </button>
                )}
                <button
                  onClick={() => setMode(mode === "full" ? "clean" : "full")}
                  title="Toggle answer style"
                  className="mono text-[9.5px] tracking-[0.1em] px-2 py-1.5 rounded-md border border-[#26272b] text-[#9b9a95] hover:text-white hover:border-[#33353a] transition-colors whitespace-nowrap"
                >
                  {mode === "full" ? "📻 FULL ADDRESS" : "📋 PLAIN BRIEF"}
                </button>
                <button
                  onClick={() => send()}
                  disabled={busy || !input.trim()}
                  className="display text-[15px] px-4 py-1.5 rounded-md bg-[#ff9933] text-[#1a1206] hover:bg-[#ffb266] disabled:opacity-30 disabled:cursor-not-allowed transition-colors tracking-wider"
                >
                  पूछो
                </button>
              </div>
            </div>
            {landing && (
              <div className="mono text-[9.5px] text-[#5c5b58] mt-2 text-center">
                ANSWERS SYNTHESIZED FROM{" "}
                {stats ? stats.total_words.toLocaleString() : "…"} TRANSCRIBED WORDS · HINDI
                AND ENGLISH BOTH INDEXED · CITATIONS LINK TO EXACT MOMENTS
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
