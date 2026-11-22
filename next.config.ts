import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The floating dev badge sits on top of the inbox panels; errors still show.
  devIndicators: false,
  // The docs' Markdown pages are read at runtime by the .md copies and the feedback check.
  outputFileTracingIncludes: {
    "/api/docs/**/*": ["./content/docs/**/*"],
    "/docs/**/*": ["./content/docs/**/*"],
  },
  async rewrites() {
    return {
      beforeFiles: [
        // Every docs page as Markdown, for AI tools: /docs/quickstart.md, /docs.md.
        { source: "/docs.md", destination: "/api/docs/markdown" },
        { source: "/docs/:path([a-z0-9/-]+)\\.md", destination: "/api/docs/markdown?path=:path" },
        // …and for clients that ask for Markdown on the normal address.
        { source: "/docs", has: [{ type: "header", key: "accept", value: ".*text/(?:x-)?markdown.*" }], destination: "/api/docs/markdown" },
        { source: "/docs/:path([a-z0-9/-]+)", has: [{ type: "header", key: "accept", value: ".*text/(?:x-)?markdown.*" }], destination: "/api/docs/markdown?path=:path" },
        { source: "/docs/llms.txt", destination: "/llms.txt" },
        { source: "/docs/llms-full.txt", destination: "/llms-full.txt" },
        { source: "/docs/openapi.json", destination: "/openapi.json" },
      ],
    };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Nobody else may frame the app (clickjacking), except the chat window below.
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        // The chat window runs in an iframe on customers' websites (see public/widget.js).
        source: "/widget/:path*",
        headers: [{ key: "Content-Security-Policy", value: "frame-ancestors *" }],
      },
      {
        // The docs' addresses answer with HTML or Markdown depending on Accept (see rewrites), so caches must keep both apart.
        source: "/docs/:path*",
        headers: [{ key: "Vary", value: "Accept" }],
      },
      {
        // Uploaded files are untrusted: never let them run scripts on our origin.
        source: "/api/files/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox; frame-ancestors 'self'",
          },
        ],
      },
    ];
  },
  images: {
    // 90 keeps the small UI text in the hero screenshots crisp.
    qualities: [75, 90],
  },
};

export default nextConfig;
