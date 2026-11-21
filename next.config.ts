import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The floating dev badge sits on top of the inbox panels; errors still show.
  devIndicators: false,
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
