import { Suspense } from "react";
import Shell from "@/components/Shell";
import Chat from "@/components/Chat";
import quotesJson from "@/data/quotes.json";

export default function Page() {
  return (
    <Shell>
      <Suspense
        fallback={
          <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-16 mono text-[11px] text-[#6b6a66] caret">
            loading the archive…
          </div>
        }
      >
        <Chat
          quotes={quotesJson as { videoId: string; title: string; t: number; text: string }[]}
        />
      </Suspense>
    </Shell>
  );
}
