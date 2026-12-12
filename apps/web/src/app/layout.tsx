import type { Metadata, Viewport } from "next";
import {
  Barlow_Condensed,
  Inter,
  Inter_Tight,
  Pixelify_Sans,
} from "next/font/google";
import type { ReactNode } from "react";
import { Providers } from "@/app/providers";
import { AppShell } from "@/components/shell/app-shell";
import { ServiceWorkerRegister } from "@/components/shell/service-worker-register";
import { UpstreamOriginsScript } from "@/components/shell/upstream-origins-script";
import { FAVICON_VERSION } from "@/lib/favicon";
import {
  THEME_BACKGROUND,
  THEME_BOOT_SCRIPT,
  type ThemePreference,
} from "@/lib/theme";
import { getViewer } from "@/server/viewer";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const interTight = Inter_Tight({
  variable: "--font-inter-tight",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

/** Billboard titles only: the home feature and the channel name. */
const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["700"],
});

const pixelifySans = Pixelify_Sans({
  variable: "--font-pixelify",
  subsets: ["latin"],
  weight: ["600"],
});

export const metadata: Metadata = {
  title: {
    default: "owntube",
    template: "%s · owntube",
  },
  description: "Self-hosted video front-end with Piped / Invidious",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: `/favicon-dark.ico?v=${FAVICON_VERSION}`, sizes: "any" }],
    apple: [
      {
        url: `/logo-dark.png?v=${FAVICON_VERSION}`,
        type: "image/png",
        sizes: "180x180",
      },
    ],
  },
};

export async function generateViewport(): Promise<Viewport> {
  const viewer = await getViewer();
  const preference = viewer?.settings.theme ?? "system";
  return {
    viewportFit: "cover",
    themeColor:
      preference === "system"
        ? [
            {
              media: "(prefers-color-scheme: light)",
              color: THEME_BACKGROUND.light,
            },
            {
              media: "(prefers-color-scheme: dark)",
              color: THEME_BACKGROUND.dark,
            },
          ]
        : THEME_BACKGROUND[preference],
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const viewer = await getViewer();
  const preference: ThemePreference = viewer?.settings.theme ?? "system";

  return (
    // The boot script resolves "system" before paint, so the server value may differ.
    <html
      lang="en"
      suppressHydrationWarning
      data-theme={preference === "system" ? "dark" : preference}
      data-theme-preference={preference}
      className={`${inter.variable} ${interTight.variable} ${barlowCondensed.variable} ${pixelifySans.variable}`}
    >
      <head>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: theme must apply before first paint
          dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }}
        />
        <UpstreamOriginsScript />
      </head>
      <body>
        <Providers signedIn={viewer !== null}>
          <ServiceWorkerRegister />
          <AppShell account={viewer ? { email: viewer.email } : null}>
            {children}
          </AppShell>
        </Providers>
      </body>
    </html>
  );
}
