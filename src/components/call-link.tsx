"use client";

import type { ReactNode } from "react";
import { markCall } from "@/lib/call-flag";

/** Telefon-Link, der sich den Anruf merkt – nur dann zählt der Eintrag als Anruf. */
export function CallLink({ leadId, href, className, children }: { leadId: string; href: string; className?: string; children: ReactNode }) {
  return (
    <a href={href} className={className} onClick={() => markCall(leadId)}>
      {children}
    </a>
  );
}
