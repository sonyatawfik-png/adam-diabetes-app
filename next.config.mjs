/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        // Baseline security headers on every response.
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },                     // health app: never framed
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" }   // a health app is nobody's search result
        ]
      },
      {
        // The service worker must revalidate on every load, or updates
        // (including security fixes) can be pinned by an old cached worker.
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }]
      },
      {
        // Health data endpoints are never cacheable by intermediaries.
        source: "/api/(.*)",
        headers: [{ key: "Cache-Control", value: "no-store" }]
      }
    ];
  }
};
export default nextConfig;
