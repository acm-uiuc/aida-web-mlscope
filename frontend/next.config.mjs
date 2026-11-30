import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

export default function config(phase) {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    // GitHub Pages resolves directory indexes. Next's dev server serves public files by filename.
    return {
      trailingSlash: true,
      rewrites: async () => [{ source: "/ml_scope/", destination: "/ml_scope/index.html" }],
    };
  }
  return {
    output: "export",
    trailingSlash: true,
    basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  };
}
