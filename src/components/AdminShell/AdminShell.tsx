"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { AuthMenu } from "../AuthMenu";
import { adminGroupsFor, adminSectionFor } from "./adminSections";
import { cn } from "@/lib/utils";

/**
 * The admin portal around every /admin page: a top bar (back to the app,
 * your account), and for staff a menu of every admin page grouped by what it
 * feeds — down the side on desktop, a scrolling row on phones — with the
 * page's title above it. Each page still checks your role itself; for
 * anyone else this is just the bar.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, isLoading: isAuthLoading, signInWithGoogle, signOut } = useAuth();
  const { isStaff, isAdmin } = useIsAdmin();
  const groups = adminGroupsFor(isAdmin);
  const current = adminSectionFor(pathname);

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-40 flex items-center gap-4 border-b border-chrome-700 bg-chrome-800 px-4 py-3 lg:px-6">
        <Link href="/admin" className="flex items-center gap-2 text-white">
          <Image src="/resources/logo.png" alt="" width={28} height={28} />
          <span className="text-base font-semibold">
            VGC Box <span className="font-normal text-chrome-300">Admin</span>
          </span>
        </Link>
        <Link href="/" className="ml-auto text-sm font-medium text-chrome-200 hover:text-white">
          ← Back to the app
        </Link>
        <AuthMenu
          user={user}
          isLoading={isAuthLoading}
          onSignIn={signInWithGoogle}
          onSignOut={signOut}
        />
      </header>

      {!isStaff ? (
        children
      ) : (
        <div className="flex flex-1 flex-col md:flex-row">
          <nav
            aria-label="Admin"
            className="shrink-0 border-b border-zinc-200 bg-raised md:sticky md:top-[57px] md:h-[calc(100vh-57px)] md:w-56 md:overflow-y-auto md:border-r md:border-b-0"
          >
            {/* Phones: one scrolling row of every page. */}
            <ul className="flex [scrollbar-width:none] gap-1 overflow-x-auto px-3 py-2 md:hidden">
              {groups
                .flatMap((group) => group.sections)
                .map((section) => (
                  <li key={section.href} className="shrink-0">
                    <AdminLink
                      href={section.href}
                      label={section.label}
                      active={current?.href === section.href}
                    />
                  </li>
                ))}
            </ul>
            {/* Desktop: grouped down the side. */}
            <div className="hidden flex-col gap-5 px-3 py-5 md:flex">
              <AdminLink href="/admin" label="Overview" active={pathname === "/admin"} />
              {groups.map((group) => (
                <div key={group.label} className="flex flex-col gap-1">
                  <h2 className="px-2.5 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
                    {group.label}
                  </h2>
                  <ul className="flex flex-col gap-0.5">
                    {group.sections.map((section) => (
                      <li key={section.href}>
                        <AdminLink
                          href={section.href}
                          label={section.label}
                          active={current?.href === section.href}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </nav>

          <main className="flex min-w-0 flex-1 flex-col">
            {current && (
              <div className="border-b border-zinc-200 px-6 pt-5 pb-4">
                <h1 className="text-xl font-semibold text-zinc-900">{current.label}</h1>
                <p className="mt-0.5 text-sm text-zinc-500">{current.description}</p>
              </div>
            )}
            {children}
          </main>
        </div>
      )}
    </div>
  );
}

function AdminLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "block rounded-md px-2.5 py-1.5 text-sm whitespace-nowrap transition-colors",
        active
          ? "bg-chrome-800 font-medium text-white"
          : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900",
      )}
    >
      {label}
    </Link>
  );
}
