import type { Metadata } from "next";
import type { ReactNode } from "react";
import { privateMetadata } from "@/lib/site";
import { AdminShell } from "@/components/AdminShell";

/** The admin pages: titled, kept out of search, inside the admin portal (its own bar and menu — no site header or footer). */
export const metadata: Metadata = privateMetadata("Admin");

export default function Layout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
