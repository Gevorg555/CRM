import type { LeadStatus } from "@prisma/client";

export type ContactState =
  | { kind: "ok" }
  | { kind: "blocked"; until: Date }
  | { kind: "blacklist" };

/** Darf der Lead gerade kontaktiert werden? (Blacklist schlägt Sperre) */
export function contactState(lead: { status: LeadStatus; blockedUntil: Date | null }): ContactState {
  if (lead.status === "BLACKLIST") return { kind: "blacklist" };
  if (lead.blockedUntil && lead.blockedUntil > new Date()) return { kind: "blocked", until: lead.blockedUntil };
  return { kind: "ok" };
}
