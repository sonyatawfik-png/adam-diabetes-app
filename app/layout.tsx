import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ThemeProvider, themeInitScript } from "@/components/app/theme-provider";
import { Toaster } from "@/components/app/toaster";

export const metadata: Metadata = {
  title: "GlucoTrack Pro",
  description: "Personal diabetes tracking — calm, private, yours.",
  // The manifest link is what makes the app installable — its absence was a
  // release-blocking bug caught in the v3.0 production audit.
  manifest: "/manifest.json",
  icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "GlucoTrack" }
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0E1116" },
    { media: "(prefers-color-scheme: light)", color: "#F7F8FA" }
  ],
  width: "device-width", initialScale: 1, viewportFit: "cover"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <ThemeProvider>
          <Toaster>{children}</Toaster>
        </ThemeProvider>
      </body>
    </html>
  );
}
