import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/caveat";
import "@fontsource-variable/dancing-script";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/inter";
import "@fontsource-variable/lora";
import "@fontsource-variable/montserrat";
import "@fontsource-variable/noto-sans-devanagari";
import "@fontsource-variable/noto-sans-tamil";
import "@fontsource-variable/noto-serif-devanagari";
import "@fontsource-variable/noto-serif-tamil";
import "@fontsource-variable/oswald";
import "@fontsource-variable/playfair-display";
import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import { themeScript } from "@/lib/theme-script";

export const metadata: Metadata = {
  title: "Visionary Studio AI",
  description: "Design posters, posts and cards in your browser.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
