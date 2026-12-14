"use client";

import { usePathname } from "next/navigation";
import { useMessages } from "@/hooks/useLanguage";
import { cn } from "@/lib/utils";

const TWITTER_URL = "https://x.com/AnthosVGC";

/** "VGC Box developed by AnthosVGC [Twitter]" — the footer's credit, also shown where a page has no footer. */
export function FooterCredit({ className }: { className?: string }) {
  const t = useMessages();
  return (
    <p className={cn("text-xs font-medium text-zinc-700", className)}>
      {t.footer.credit} [
      <a
        href={TWITTER_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-zinc-900 underline hover:text-zinc-700"
      >
        Twitter
      </a>
      ]
    </p>
  );
}

export function Footer() {
  const t = useMessages();
  const pathname = usePathname();
  // The Damage Calculator shows it only between lg and xl: below lg its roster bar is fixed to
  // the bottom (the footer only added scrolling under it), and from xl the credit sits at the
  // bottom of its Field column instead.
  const isCalc = pathname === "/damage-calc";
  // The admin portal has its own bar and menu — no site footer.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;
  // Nor the Team Builder (a new team's, or a saved one's /teams/<id>/edit): it's a workspace.
  if (pathname === "/team-builder" || /^\/teams\/[^/]+\/edit$/.test(pathname)) return null;
  return (
    <footer
      className={cn(
        "bg-zinc-100 px-6 py-4 text-center text-xs text-zinc-700",
        isCalc && "hidden lg:block xl:hidden",
      )}
    >
      <FooterCredit />
      <p className="mt-2 text-zinc-500">{t.footer.disclaimer}</p>
    </footer>
  );
}
