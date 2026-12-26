import type { Metadata } from "next";
import type { ReactNode } from "react";
import { privateMetadata } from "@/lib/site";

/** An opponent's team in the Team Builder: titled, kept out of search. */
export const metadata: Metadata = privateMetadata("Edit opponent");

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
