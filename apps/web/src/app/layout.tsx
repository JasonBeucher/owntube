import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Pixelify_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { Providers } from "@/app/providers";
import { UserNav } from "@/components/auth/user-nav";
import { SwRegister } from "@/components/pwa/sw-register";
import { FaviconInitScript } from "@/components/settings/favicon-init-script";
import { AppShell } from "@/components/shell/app-shell";
import { MobileAccountMenu } from "@/components/shell/mobile-account-menu";
import { UiScale } from "@/components/shell/ui-scale";
import { UpstreamOriginsScript } from "@/components/shell/upstream-origins-script";
import { FAVICON_VERSION } from "@/lib/favicon";
import { auth } from "@/server/auth";
import "./globals.css";

const pixelifySans = Pixelify_Sans({
  variable: "--font-pixelify",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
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

export const viewport: Viewport = {
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const session = await auth();
  const isLoggedIn = Boolean(session?.user?.id);

  return (
    // Font variables live on <html> so tokens declared on :root can resolve them.
    <html
      lang="en"
      suppressHydrationWarning
      className={`${pixelifySans.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <FaviconInitScript />
        <UpstreamOriginsScript />
      </head>
      <body className="font-sans antialiased">
        <Providers isLoggedIn={isLoggedIn}>
          <UiScale />
          <SwRegister />
          <AppShell
            isLoggedIn={isLoggedIn}
            topbarRight={<UserNav />}
            bottomNavAccount={<MobileAccountMenu />}
          >
            {children}
          </AppShell>
        </Providers>
      </body>
    </html>
  );
}
