"use client";

import type { LeadStatus } from "@prisma/client";
import { EXIT_STAGES, PIPELINE_STAGES, STATUS_HINTS, STATUS_LABELS } from "@/lib/labels";
import { cx } from "./ui";

/**
 * Pipeline-Leiste auf der Lead-Seite. Ein Klick merkt die Phase nur vor –
 * gespeichert wird sie zusammen mit dem Eintrag.
 */
export function StatusBar({
  status,
  draft,
  onDraft,
}: {
  status: LeadStatus;
  draft: LeadStatus | null;
  onDraft: (s: LeadStatus | null) => void;
}) {
  const shown = draft ?? status;
  const shownIndex = PIPELINE_STAGES.indexOf(shown);
  const savedIndex = PIPELINE_STAGES.indexOf(status);
  const choose = (s: LeadStatus) => onDraft(s === status ? null : s);

  return (
    <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-2">
      <ol className="flex min-w-[20rem] flex-1 items-stretch gap-1 text-xs" aria-label="Pipeline">
        {PIPELINE_STAGES.map((s, i) => {
          const reached = shownIndex >= i;
          const savedReached = savedIndex >= i;
          const current = shown === s;
          return (
            <li key={s} className="flex-1">
              <button
                type="button"
                onClick={() => choose(s)}
                title={STATUS_HINTS[s]}
                aria-current={status === s ? "step" : undefined}
                className={cx(
                  "group flex w-full flex-col items-center gap-1 rounded px-1 py-1 hover:bg-zinc-50",
                  draft === s && "outline-2 outline-offset-1 outline-dashed outline-indigo-400",
                )}
              >
                <span
                  className={cx(
                    "h-2 w-full rounded-full transition-colors",
                    reached
                      ? draft && !savedReached
                        ? "bg-indigo-300"
                        : shown === "ABGESCHLOSSEN"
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
              shown === s
                ? s === "BLACKLIST"
                  ? "border-red-600 bg-red-600 text-white"
                  : "border-zinc-600 bg-zinc-600 text-white"
                : s === "BLACKLIST"
                  ? "border-red-200 text-red-700 hover:bg-red-50"
                  : "border-zinc-300 text-zinc-600 hover:bg-zinc-100",
              draft === s && "outline-2 outline-offset-1 outline-dashed outline-indigo-400",
            )}
          >
            {STATUS_LABELS[s]}
          </button>
        ))}
      </div>
      {draft && (
        <div className="w-full text-xs text-indigo-700">
          Wird beim Speichern gesetzt: <b>{STATUS_LABELS[draft]}</b>{" "}
          <button type="button" onClick={() => onDraft(null)} className="ml-1 text-zinc-500 underline">
            verwerfen
          </button>
        </div>
      )}
    </div>
  );
}
