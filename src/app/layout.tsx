import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { Footer } from "@/components/Footer";
import { Toaster } from "@/components/Toast";
import { FirebaseAnalytics } from "@/components/FirebaseAnalytics";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { RegulationConfigProvider } from "@/components/RegulationConfigProvider";
import { loadRegulationConfig } from "@/lib/server/regulationConfig";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL, TAGLINE } from "@/lib/site";

/**
 * Sets the "dark" class on <html> before the page paints, so there's no
 * flash of the wrong theme while React hydrates — this has to run as a
 * blocking (not deferred) script, since the whole point is that it finishes
 * before first paint. Mirrors useTheme's own storage key/fallback exactly
 * (localStorage "theme" if the user's picked one before, else the OS-level
 * prefers-color-scheme) so the class this sets is never immediately
 * contradicted once useTheme's effect runs on mount. Also sets <html lang>
 * from the app language (see useLanguage) — the saved pick, else the browser's
 * first language the app has text for, matching browserAppLanguage — for screen readers and spelling,
 * and marks a closed home intro (see MetaIntro) and closed page tips (see
 * PageTips) so they never flash.
 */
const THEME_INIT_SCRIPT = `
  (function () {
    try {
      var stored = localStorage.getItem("theme");
      var isDark = stored ? stored === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
      if (isDark) document.documentElement.classList.add("dark");
      var language = localStorage.getItem("appLanguage");
      if (!language) {
        var preferred = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
        for (var i = 0; i < preferred.length; i++) {
          var primary = String(preferred[i] || "").toLowerCase().split("-")[0];
          if (primary === "en" || primary === "es") { language = primary; break; }
        }
      }
      if (language === "es") document.documentElement.lang = language;
      if (localStorage.getItem("homeIntroDismissed")) document.documentElement.dataset.introDismissed = "";
      var hiddenTips = localStorage.getItem("hiddenTips");
      if (hiddenTips) document.documentElement.dataset.hiddenTips = hiddenTips;
    } catch (e) {}
  })();
`;

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// The site-wide defaults (see src/lib/site.ts): each page sets its own
// title — shown as "Damage Calculator · VGC Box" — and description.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} — ${TAGLINE}`, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "Pokémon VGC",
    "VGC",
    "Pokémon Champions",
    "metagame",
    "usage stats",
    "damage calculator",
    "team builder",
    "speed tiers",
    "pokepaste",
    "teams",
  ],
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: `${SITE_NAME} — ${TAGLINE}`,
    description: SITE_DESCRIPTION,
    locale: "en_US",
    alternateLocale: ["es_ES"],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} — ${TAGLINE}`,
    description: SITE_DESCRIPTION,
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const regulationConfig = await loadRegulationConfig();
  return (
    <html
      lang="en"
      className={cn(geistSans.variable, geistMono.variable, "h-full antialiased")}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col bg-zinc-50 pb-[calc(var(--mobile-bar-height,0px)+var(--calc-bar-height,0px))] xl:pb-0">
        <Script
          id="theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
        {/* The admin's regulation settings (new regulations, the current one), applied before anything renders. */}
        <RegulationConfigProvider config={regulationConfig}>
          <TooltipProvider>
            {children}
            <Footer />
          </TooltipProvider>
        </RegulationConfigProvider>
        <Toaster />
        <FirebaseAnalytics />
      </body>
    </html>
  );
}
