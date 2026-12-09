import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // corpus.json (7.9 MB) is imported server-side. Standalone output is only
  // enabled for the Docker image (BUILD_STANDALONE=1) to keep it small;
  // regular `npm run build && npm start` uses the default output.
  ...(process.env.BUILD_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  // z-ai-web-dev-sdk is an OPTIONAL runtime dependency (dynamically imported
  // and guarded) — external so bundlers never resolve it at build time.
  serverExternalPackages: ["z-ai-web-dev-sdk"],
};

export default nextConfig;
