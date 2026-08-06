import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GlucoTrack Pro",
    short_name: "GlucoTrack",
    description: "Personal diabetes tracking — calm, private, yours.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#0E1116",
    theme_color: "#0E1116",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ],
    shortcuts: [
      { name: "Log reading", url: "/check/spot" },
      { name: "Doctor Summary", url: "/reports/doctor" }
    ]
  };
}
