"use client";

import type { AppointmentNext, AppointmentResult, AppointmentType } from "@prisma/client";
import { useActionState, useState } from "react";
import type { AppointmentFormState } from "@/app/actions/appointments";
import { NEXT_LABELS, NEXT_OPTIONS, RESULT_LABELS } from "@/lib/labels";
import { quickDate } from "./datetime-input";
import { Alert, btn, cx, inputCls, inputInline } from "./ui";

const RESULTS: AppointmentResult[] = ["GEFUEHRT", "NO_SHOW", "ABGESAGT"];

/** Ergebnis eines QC/SC-Termins eintragen (erscheint, sobald der Termin fällig ist). */
export function AppointmentResultForm({
  action,
  type,
  title,
}: {
  action: (s: AppointmentFormState, fd: FormData) => Promise<AppointmentFormState>;
  type: AppointmentType;
  title: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [result, setResult] = useState<AppointmentResult | "">("");
  const [next, setNext] = useState<AppointmentNext | "">("");
  const [date, setDate] = useState("");

  const needsDate = next === "SC_VEREINBART" || next === "FOLLOW_UP";
  const optionalDate = result === "NO_SHOW" || result === "ABGESAGT";
  const iso = date ? new Date(date).toISOString() : "";

  return (
    <form
      action={formAction}
      className="space-y-2 rounded-lg border border-amber-300 bg-amber-50/60 p-4"
      onSubmit={(e) => {
        if (!result || (result === "GEFUEHRT" && !next) || (needsDate && !date)) e.preventDefault();
      }}
    >
      <div className="text-sm font-semibold text-amber-900">⏱ Ergebnis eintragen: {title}</div>
      <input type="hidden" name="result" value={result} />
      <input type="hidden" name="next" value={result === "GEFUEHRT" ? next : ""} />
      <input type="hidden" name="date" value={needsDate || optionalDate ? iso : ""} />

      <Row label="Termin">
        {RESULTS.map((r) => (
          <Chip
            key={r}
            active={result === r}
            onClick={() => {
              setResult(r);
              setNext("");
              setDate("");
            }}
          >
            {RESULT_LABELS[r]}
          </Chip>
        ))}
      </Row>

      {result === "GEFUEHRT" && (
        <Row label="Weiter">
          {NEXT_OPTIONS[type].map((n) => (
            <Chip
              key={n}
              active={next === n}
              onClick={() => {
                setNext(n);
                if ((n === "SC_VEREINBART" || n === "FOLLOW_UP") && !date) setDate(quickDate(7));
              }}
            >
              {NEXT_LABELS[n]}
            </Chip>
          ))}
        </Row>
      )}

      {(needsDate || optionalDate) && (
        <Row label={next === "SC_VEREINBART" ? "SC am" : next === "FOLLOW_UP" ? "Follow-Up am" : "Neu klären am"}>
          <input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} className={cx(inputInline, "py-1")} />
          {optionalDate && <span className="self-center text-xs text-zinc-500">optional – legt eine Wiedervorlage an</span>}
        </Row>
      )}

      {result && (
        <Row label="Notiz">
          <input name="note" placeholder="optional" className={cx(inputCls, "py-1")} />
        </Row>
      )}

      {state?.error && <Alert kind="error">{state.error}</Alert>}
      <div className="flex justify-end">
        <button
          className={btn.primary}
          disabled={pending || !result || (result === "GEFUEHRT" && !next) || (needsDate && !date)}
        >
          {pending ? "Speichern …" : "Ergebnis speichern"}
        </button>
      </div>
    </form>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-1.5 text-sm">
      <span className="w-24 shrink-0 pt-1.5 text-xs text-zinc-600">{label}</span>
      <div className="flex flex-1 flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "rounded-full border px-3 py-1 text-sm",
        active ? "border-indigo-600 bg-indigo-600 text-white" : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50",
      )}
    >
      {children}
    </button>
  );
}
