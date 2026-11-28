"use client";

import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { adminGroupsFor } from "@/components/AdminShell";
import { Button } from "@/components/Button";

/** The admin portal's home: every admin page you can use, grouped, with what it's for. */
export default function AdminHomePage() {
  const { user, isLoading: isAuthLoading, signInWithGoogle } = useAuth();
  const { isStaff, isAdmin, isLoading: roleLoading } = useIsAdmin();

  if (isAuthLoading) return null;
  if (!user) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-zinc-700">Sign in to continue.</p>
        <Button onClick={signInWithGoogle}>Sign in with Google</Button>
      </div>
    );
  }
  if (roleLoading) return null;
  if (!isStaff) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="text-lg font-semibold text-zinc-900">Not authorized</p>
        <p className="text-sm text-zinc-600">
          The admin portal is only available to moderators and admins.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 p-6">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">Admin</h1>
        <p className="mt-0.5 text-sm text-zinc-500">
          {isAdmin ? "You're an admin." : "You're a moderator."} Pick what to work on.
        </p>
      </div>
      {adminGroupsFor(isAdmin).map((group) => (
        <section key={group.label} className="flex flex-col gap-3">
          <h2 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
            {group.label}
          </h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {group.sections.map((section) => (
              <li key={section.href}>
                <Link
                  href={section.href}
                  className="flex h-full flex-col gap-1 rounded-lg border border-zinc-200 bg-raised p-4 shadow-xs transition-colors hover:border-zinc-400"
                >
                  <span className="text-sm font-semibold text-zinc-900">{section.label}</span>
                  <span className="text-sm text-zinc-500">{section.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
