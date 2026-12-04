"use client";

import type { LeadStatus } from "@prisma/client";
import { useTransition } from "react";
import { setStatus } from "@/app/actions/leads";
import { EXIT_STAGES, PIPELINE_STAGES, STATUS_HINTS, STATUS_LABELS } from "@/lib/labels";
import { cx } from "./ui";

/** Pipeline-Leiste auf der Lead-Seite: Klick auf eine Phase setzt den Status. */
export function StatusBar({ leadId, status }: { leadId: string; status: LeadStatus }) {
  const [pending, startTransition] = useTransition();
  const stageIndex = PIPELINE_STAGES.indexOf(status);
  const isExit = stageIndex === -1;

  function choose(next: LeadStatus) {
    if (next === status || pending) return;
    if (
      next === "BLACKLIST" &&
      !confirm("Lead auf die Blacklist setzen? Er darf danach nicht mehr kontaktiert werden; offene Wiedervorlagen werden gelöscht.")
    )
      return;
    const fd = new FormData();
    fd.set("id", leadId);
    fd.set("status", next);
    startTransition(() => setStatus(fd));
  }

  return (
    <div className={cx("flex flex-1 flex-wrap items-center gap-x-4 gap-y-2", pending && "opacity-60")}>
      <ol className="flex min-w-[20rem] flex-1 items-stretch gap-1 text-xs" aria-label="Pipeline">
        {PIPELINE_STAGES.map((s, i) => {
          const reached = !isExit && stageIndex >= i;
          const current = stageIndex === i;
          return (
            <li key={s} className="flex-1">
              <button
                type="button"
                onClick={() => choose(s)}
                title={`${STATUS_HINTS[s]} – klicken zum Setzen`}
                aria-current={current ? "step" : undefined}
                className="group flex w-full flex-col items-center gap-1 rounded px-1 py-1 hover:bg-zinc-50"
              >
                <span
                  className={cx(
                    "h-2 w-full rounded-full transition-colors",
                    reached
                      ? status === "ABGESCHLOSSEN"
                        ? "bg-emerald-500"
                        : "bg-indigo-500"
                      : "bg-zinc-200 group-hover:bg-indigo-200",
                  )}
                />
                <span className={cx("whitespace-nowrap", current ? "font-semibold text-zinc-900" : "text-zinc-500 group-hover:text-zinc-800")}>
                  {STATUS_LABELS[s]}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="flex items-center gap-1 text-xs">
        {EXIT_STAGES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => choose(s)}
            title={STATUS_HINTS[s]}
            className={cx(
              "rounded-full border px-2.5 py-0.5",
              status === s
                ? s === "BLACKLIST"
                  ? "border-red-600 bg-red-600 text-white"
                  : "border-zinc-600 bg-zinc-600 text-white"
                : s === "BLACKLIST"
                  ? "border-red-200 text-red-700 hover:bg-red-50"
                  : "border-zinc-300 text-zinc-600 hover:bg-zinc-100",
            )}
          >
            {STATUS_LABELS[s]}
          </button>
        ))}
      </div>
    </div>
  );
}
