"use client";

import React from "react";

// Minimal inline renderer: **bold**, [n] citation chips (also [1,2] / [1, 2]).
// Language-agnostic — Hindi (Devanagari) and English answers render as-is.
export function renderMkbText(
  text: string,
  onCite?: (n: number) => void
): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*)|(\[\d{1,2}(?:\s*,\s*\d{1,2})+\]|\[\d{1,2}\])/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = regex.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) {
      out.push(
        <strong key={key++} className="text-white font-semibold">
          {tok.slice(2, -2)}
        </strong>
      );
    } else {
      const nums = tok
        .slice(1, -1)
        .split(",")
        .map((x) => parseInt(x.trim(), 10))
        .filter((n) => !isNaN(n));
      for (const n of nums) {
        out.push(
          <button
            key={key++}
            className="cite"
            onClick={() => onCite?.(n)}
            title={`Source ${n}`}
          >
            {n}
          </button>
        );
      }
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function MkbProse({
  text,
  onCite,
  caret = false,
}: {
  text: string;
  onCite?: (n: number) => void;
  caret?: boolean;
}) {
  const paras = text.split(/\n{1,}/).filter((p) => p.trim().length);
  const isDeva = /[\u0900-\u097F]/.test(text);
  return (
    <div
      className={`text-[15px] leading-[1.8] text-[#e9e7e2] ${
        isDeva ? "deva" : ""
      } ${caret ? "caret" : ""}`}
    >
      {paras.map((p, i) => (
        <p key={i} className={i > 0 ? "mt-4" : ""}>
          {renderMkbText(p, onCite)}
        </p>
      ))}
    </div>
  );
}
