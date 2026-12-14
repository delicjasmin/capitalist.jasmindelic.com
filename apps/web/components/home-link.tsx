"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";

const HOME_LINK_CLASS =
  "inline-flex items-center gap-2 rounded-lg border border-emerald-400/15 bg-emerald-950/40 px-2.5 py-1.5 text-xs font-medium text-emerald-200/80 transition hover:border-emerald-400/40 hover:bg-emerald-950/80 hover:text-emerald-50";

export function HomeLink({
  children = "Home",
  className,
}: {
  children?: string;
  className?: string;
}) {
  return (
    <Link
      href="/"
      className={className ? `${HOME_LINK_CLASS} ${className}` : HOME_LINK_CLASS}
    >
      <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
      {children}
    </Link>
  );
}
