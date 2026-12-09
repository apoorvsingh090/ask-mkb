"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "पूछो · Ask" },
  { href: "/library", label: "Library" },
  { href: "/insights", label: "Insights" },
  { href: "/method", label: "Method" },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <div className="relative z-[2] min-h-screen flex flex-col">
      <header className="sticky top-0 z-50 bg-[#0a0a0b]/85 backdrop-blur-md hairline">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <span className="w-6 h-6 grid place-items-center bg-[#ff9933] text-[#1a1206] text-[13px] leading-none deva font-semibold">
              मन
            </span>
            <span className="deva text-[17px] font-semibold tracking-wide group-hover:text-white transition-colors">
              मन की बात<span className="text-[#ff9933]">·</span>Archives
            </span>
            <span className="mono text-[9px] text-[#6b6a66] hidden sm:inline mt-0.5">v1.0</span>
          </Link>
          <nav className="flex items-center gap-1 ml-auto overflow-x-auto">
            {NAV.map((item) => {
              const active =
                item.href === "/" ? path === "/" : path.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 text-[13px] rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? "text-white bg-[#191a1c] border border-[#33353a]"
                      : "text-[#9b9a95] hover:text-white hover:bg-[#131315]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="tricolor max-w-6xl mx-auto mt-[9px] px-4 sm:px-6">
          <div className="tricolor opacity-[0.55]" />
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="hairline mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] text-[#6b6a66] mono">
          <span>
            GROUNDED IN{" "}
            <a
              href="https://www.youtube.com/playlist?list=PLBG6UuYpOcTvg9ALz7cJelclMi1oc7TQp"
              target="_blank"
              rel="noreferrer"
              className="link-saffron"
            >
              THE OFFICIAL PLAYLIST
            </a>{" "}
            +{" "}
            <a
              href="https://pmonradio.nic.in/archives.html"
              target="_blank"
              rel="noreferrer"
              className="link-saffron"
            >
              PMOnRadio
            </a>
          </span>
          <span>UNOFFICIAL RESEARCH TOOL — NOT AFFILIATED WITH PMO OR GOVERNMENT OF INDIA</span>
          <span>ANSWERS ARE AI-GENERATED RECONSTRUCTIONS — WITH SOURCES</span>
          <span className="ml-auto">EVERY ANSWER CITED. EVERY CITATION VERIFIABLE.</span>
        </div>
      </footer>
    </div>
  );
}
