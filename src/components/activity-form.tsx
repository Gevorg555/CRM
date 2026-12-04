"use client";

import type { ContactOutcome } from "@prisma/client";
import { useActionState, useState, useTransition } from "react";
import type { ActivityFormState } from "@/app/actions/leads";
import { OUTCOME_LABELS, OUTCOMES_NEED_DATE, entries } from "@/lib/labels";
import { quickDate } from "./datetime-input";
import { Alert, btn, cx, inputCls } from "./ui";

type User = { id: string; name: string };

const QUICK = [
  { key: "1", label: "Morgen", days: 1 },
  { key: "3", label: "3 Tage", days: 3 },
  { key: "7", label: "1 Woche", days: 7 },
  { key: "14", label: "2 Wochen", days: 14 },
  { key: "30", label: "1 Monat", days: 30 },
] as const;

export function ActivityForm({
  action,
  blacklisted,
  users,
  defaultAssignee,
}: {
  action: (s: ActivityFormState, fd: FormData) => Promise<ActivityFormState>;
  blacklisted?: boolean;
  users: User[];
  defaultAssignee: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  // Nach erfolgreichem Speichern Formular neu aufbauen (leeren)
  return (
    <Inner
      key={state?.ok ?? 0}
      state={state}
      formAction={formAction}
      blacklisted={blacklisted}
      users={users}
      defaultAssignee={defaultAssignee}
    />
  );
}

function Inner({
  state,
  formAction,
  blacklisted,
  users,
  defaultAssignee,
}: {
  state: ActivityFormState;
  formAction: (fd: FormData) => void;
  blacklisted?: boolean;
  users: User[];
  defaultAssignee: string;
}) {
  const [pending, startTransition] = useTransition();
  const [outcome, setOutcome] = useState<ContactOutcome | "">("");
  const [when, setWhen] = useState<string>(""); // "" = keine, "1"/"3"/… = Schnellwahl, "custom" = Datum
  const [custom, setCustom] = useState(quickDate(7));
  const [clientError, setClientError] = useState("");

  const isBlacklist = outcome === "BLACKLIST";
  const needsDate = !!outcome && OUTCOMES_NEED_DATE.includes(outcome);
  const isTermin = outcome === "TERMIN_SETTING" || outcome === "TERMIN_CLOSING";
  const today = new Date().toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });

  const localValue = when === "custom" ? custom : when ? quickDate(Number(when)) : "";
  const iso = localValue ? new Date(localValue).toISOString() : "";
  const preview = localValue
    ? new Date(localValue).toLocaleString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : "";

  function pickOutcome(k: ContactOutcome) {
    const next = outcome === k ? "" : k;
    setOutcome(next);
    setClientError("");
    if (next === "RUECKRUF" && !when) setWhen("1");
    // Termine haben ein konkretes Datum → direkt Datumsfeld öffnen
    if (next === "TERMIN_SETTING" || next === "TERMIN_CLOSING") {
      setCustom(quickDate(7));
      setWhen("custom");
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (needsDate && !iso) {
          setClientError(isTermin ? "Bitte das Datum des Termins angeben" : "Bitte angeben, wann der Rückruf ist");
          return;
        }
        if (isBlacklist && !confirm("Lead auf die Blacklist setzen? Offene Wiedervorlagen werden gelöscht.")) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
      className="space-y-3"
    >
      <input type="hidden" name="outcome" value={outcome} />
      <input type="hidden" name="followUpDate" value={isBlacklist ? "" : iso} />

      {!blacklisted && (
        <div>
          <div className="mb-1 flex items-baseline justify-between text-xs text-zinc-500">
            <span>Ergebnis (optional – ohne Ergebnis wird es eine Notiz)</span>
            <span>📅 {today}</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {entries(OUTCOME_LABELS).map(([k, l]) => (
              <button
                key={k}
                type="button"
                aria-pressed={outcome === k}
                onClick={() => pickOutcome(k)}
                className={cx(
                  "flex items-center gap-2 rounded-md border px-3 py-1.5 text-left text-sm",
                  outcome === k
                    ? k === "BLACKLIST"
                      ? "border-red-500 bg-red-50 font-medium text-red-800"
                      : "border-indigo-500 bg-indigo-50 font-medium text-indigo-800"
                    : k === "BLACKLIST"
                      ? "border-red-200 text-red-700 hover:bg-red-50"
                      : "border-zinc-200 text-zinc-700 hover:bg-zinc-50",
                )}
              >
                <span
                  className={cx(
                    "h-3.5 w-3.5 shrink-0 rounded-full border",
                    outcome === k ? (k === "BLACKLIST" ? "border-red-600 bg-red-600" : "border-indigo-600 bg-indigo-600") : "border-zinc-400",
                  )}
                />
                {l}
              </button>
            ))}
          </div>
        </div>
      )}

      {outcome === "TERMIN_CLOSING" && <Alert kind="warn">Der Lead wird auf <b>Zweitgespräch (SC)</b> gesetzt.</Alert>}
      {outcome === "TERMIN_SETTING" && (
        <Alert kind="warn">Der Lead wird auf <b>Erstgespräch (QC)</b> gesetzt (falls er noch davor steht).</Alert>
      )}
      {isBlacklist && (
        <Alert kind="error">
          Der Lead wird auf die <b>Blacklist</b> gesetzt: keine Anrufe/E-Mails mehr, offene Wiedervorlagen werden gelöscht.
        </Alert>
      )}
      {outcome === "KEIN_INTERESSE" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="markLost" defaultChecked className="accent-indigo-600" />
          Lead als <b>Verloren</b> markieren
        </label>
      )}

      <textarea name="note" rows={3} placeholder={outcome ? "Notiz zum Gespräch …" : "Notiz …"} className={inputCls} />

      {!isBlacklist && !blacklisted && (
        <div className="rounded-md bg-zinc-50 p-3">
          <div className="flex flex-wrap items-center gap-1.5 text-sm">
            <span className="mr-1 font-medium text-zinc-600">
              ⏰ {outcome === "RUECKRUF" ? "Rückruf" : isTermin ? "Termin" : "Wiedervorlage"}
              {needsDate && <span className="text-red-600">*</span>}
            </span>
            {!needsDate && <Chip active={when === ""} onClick={() => setWhen("")}>keine</Chip>}
            {QUICK.map((q) => (
              <Chip key={q.key} active={when === q.key} onClick={() => setWhen(q.key)}>
                {q.label}
              </Chip>
            ))}
            <Chip active={when === "custom"} onClick={() => setWhen("custom")}>Datum …</Chip>
          </div>
          {when && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              {when === "custom" ? (
                <input
                  type="datetime-local"
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  className={cx(inputCls, "w-auto py-1")}
                />
              ) : (
                <span className="text-zinc-700">{preview}</span>
              )}
              <span className="text-zinc-500">für</span>
              <select name="followUpAssignee" defaultValue={defaultAssignee} className={cx(inputCls, "w-auto py-1")}>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {(clientError || state?.error) && <Alert kind="error">{clientError || state?.error}</Alert>}
      <div className="flex justify-end">
        <button type="submit" className={isBlacklist ? btn.danger : btn.primary} disabled={pending}>
          {pending ? "Speichern …" : isBlacklist ? "Auf Blacklist setzen" : "Eintrag speichern"}
        </button>
      </div>
    </form>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "rounded-full border px-2.5 py-0.5 text-xs",
        active ? "border-indigo-500 bg-indigo-600 text-white" : "border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-100",
      )}
    >
      {children}
    </button>
  );
}
