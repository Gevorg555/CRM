"use client";

import type { LeadStatus } from "@prisma/client";
import { useRef, useTransition } from "react";
import { setStatus } from "@/app/actions/leads";
import { EXIT_STAGES, PIPELINE_STAGES, STATUS_COLORS, STATUS_HINTS, STATUS_LABELS } from "@/lib/labels";
import { cx } from "./ui";

/** Status-Auswahl, die sofort speichert (Lead-Seite und Lead-Liste). */
export function StatusSelect({ leadId, status, size = "md" }: { leadId: string; status: LeadStatus; size?: "sm" | "md" }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form ref={formRef} action={setStatus}>
      <input type="hidden" name="id" value={leadId} />
      <select
        name="status"
        defaultValue={status}
        key={status}
        disabled={pending}
        aria-label="Status"
        title={STATUS_HINTS[status]}
        onChange={(e) => {
          const next = e.target.value as LeadStatus;
          if (
            next === "BLACKLIST" &&
            !confirm("Lead auf die Blacklist setzen? Er darf danach nicht mehr kontaktiert werden; offene Wiedervorlagen werden gelöscht.")
          ) {
            e.target.value = status;
            return;
          }
          const fd = new FormData(formRef.current!);
          startTransition(() => setStatus(fd));
        }}
        className={cx(
          "cursor-pointer rounded-full font-medium ring-1 ring-inset outline-none focus:ring-2 focus:ring-indigo-400 disabled:opacity-60",
          size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm",
          STATUS_COLORS[status],
        )}
      >
        <optgroup label="Pipeline">
          {PIPELINE_STAGES.map((s) => (
            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
          ))}
        </optgroup>
        <optgroup label="Ausgang">
          {EXIT_STAGES.map((s) => (
            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
          ))}
        </optgroup>
      </select>
    </form>
  );
}
