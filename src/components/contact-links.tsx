import type { LeadStatus } from "@prisma/client";
import { contactState } from "@/lib/contact";
import { fmtDate } from "@/lib/format";
import { phoneHref } from "@/lib/normalize";
import { CallLink } from "./call-link";

type L = { id: string; phone: string | null; status: LeadStatus; blockedUntil: Date | null };

/** Telefonnummer als Klick-zum-Anrufen – außer bei Blacklist oder aktiver Sperre. */
export function PhoneLink({ lead, className = "text-indigo-600 hover:underline" }: { lead: L; className?: string }) {
  if (!lead.phone) return <>—</>;
  const st = contactState(lead);
  if (st.kind === "blacklist")
    return <span className="text-zinc-400 line-through" title="Blacklist – nicht kontaktieren">{lead.phone}</span>;
  if (st.kind === "blocked")
    return (
      <span className="text-zinc-500" title={`Gesperrt bis ${fmtDate(st.until)}`}>
        🔒 {lead.phone}
      </span>
    );
  return (
    <CallLink leadId={lead.id} href={phoneHref(lead.phone)} className={className}>
      📞 {lead.phone}
    </CallLink>
  );
}
