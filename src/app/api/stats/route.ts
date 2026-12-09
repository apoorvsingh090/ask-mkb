import { STATS } from "@/lib/corpus";
import { resolveProvider, probeZai } from "@/lib/llm";

export const runtime = "nodejs";

export async function GET() {
  const { provider, model, configured } = resolveProvider();
  let resolved = provider as string;
  if (!configured) resolved = "retrieval-only";
  if (provider === "zai" && !(await probeZai())) resolved = "retrieval-only";
  return Response.json({
    ...STATS,
    llm: {
      provider: resolved,
      model: resolved === "retrieval-only" ? null : model || null,
    },
  });
}
