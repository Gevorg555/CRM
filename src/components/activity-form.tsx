"use client";

import { useActionState, useState, useTransition } from "react";
import type { ActivityFormState } from "@/app/actions/leads";
import { BLOCK_OPTIONS, OUTCOME_LABELS, entries } from "@/lib/labels";
import { DateTimeInput, quickDate } from "./datetime-input";
import { Alert, btn, cx, inputCls } from "./ui";

const TYPES = [
  { v: "KONTAKTIERT", label: "📞 Kontaktiert" },
  { v: "EMAIL", label: "✉️ E-Mail" },
  { v: "MEETING", label: "🤝 Meeting" },
  { v: "NOTIZ", label: "📝 Notiz" },
] as const;

export function ActivityForm({
  action,
  blacklisted,
}: {
  action: (s: ActivityFormState, fd: FormData) => Promise<ActivityFormState>;
  blacklisted?: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  // Nach erfolgreichem Speichern Formular neu aufbauen (leeren)
  return <Inner key={state?.ok ?? 0} state={state} formAction={formAction} blacklisted={blacklisted} />;
}

function Inner({
  state,
  formAction,
  blacklisted,
}: {
  state: ActivityFormState;
  formAction: (fd: FormData) => void;
  blacklisted?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [type, setType] = useState<string>(blacklisted ? "NOTIZ" : "KONTAKTIERT");
  const [outcome, setOutcome] = useState<string>("");
  const [followUp, setFollowUp] = useState(false);
  const [followDefault, setFollowDefault] = useState(quickDate(1));
  const [blockDays, setBlockDays] = useState("");

  const today = new Date().toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
  const isContact = type === "KONTAKTIERT";
  const isBlacklist = isContact && outcome === "BLACKLIST";
  const needsDate = isContact && (outcome === "RUECKRUF" || outcome === "TERMIN_SETTING" || outcome === "TERMIN_CLOSING");
  const showFollow = !isBlacklist && (needsDate || followUp);
  const dateLabel = outcome === "RUECKRUF" ? "Rückruf am" : outcome.startsWith("TERMIN") ? "Termin am" : "Wiedervorlage am";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (isBlacklist && !confirm("Lead auf die Blacklist setzen? Offene Wiedervorlagen werden gelöscht.")) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
      className="space-y-3"
    >
      <input type="hidden" name="type" value={type} />
      <div className="flex flex-wrap items-center gap-1.5">
        {TYPES.map((t) => (
          <button
            key={t.v}
            type="button"
            onClick={() => setType(t.v)}
            className={cx(
              "rounded-md border px-3 py-1.5 text-sm",
              type === t.v ? "border-indigo-500 bg-indigo-50 font-medium text-indigo-700" : "border-zinc-300 text-zinc-600 hover:bg-zinc-50",
            )}
          >
            {t.label}
          </button>
        ))}
        <span className="ml-auto text-xs text-zinc-500">📅 {today} (automatisch)</span>
      </div>

      {isContact && (
        <div>
          <div className="mb-1 text-xs text-zinc-500">Ergebnis (optional, nochmal klicken zum Abwählen)</div>
          <input type="hidden" name="outcome" value={outcome} />
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {entries(OUTCOME_LABELS).map(([k, l]) => (
              <button
                key={k}
                type="button"
                aria-pressed={outcome === k}
                onClick={() => {
                  const next = outcome === k ? "" : k;
                  setOutcome(next);
                  if (next) setFollowDefault(quickDate(next === "RUECKRUF" ? 1 : 7, next === "RUECKRUF" ? 10 : 9));
                }}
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

      {isContact && outcome === "TERMIN_CLOSING" && (
        <Alert kind="warn">Der Lead wird automatisch auf <b>Closing</b> gesetzt.</Alert>
      )}
      {isContact && outcome === "TERMIN_SETTING" && (
        <Alert kind="warn">Der Lead wird auf <b>Setting</b> gesetzt (falls er noch davor steht).</Alert>
      )}
      {isBlacklist && (
        <Alert kind="error">
          Der Lead wird auf die <b>Blacklist</b> gesetzt: keine Anrufe/E-Mails mehr, offene Wiedervorlagen werden gelöscht.
        </Alert>
      )}
      {isContact && outcome === "KEIN_INTERESSE" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="markLost" defaultChecked className="accent-indigo-600" />
          Lead als <b>Verloren</b> markieren
        </label>
      )}

      <textarea
        name="note"
        rows={3}
        placeholder={isContact ? "Notiz zum Gespräch …" : "Notiz …"}
        className={inputCls}
      />

      {showFollow ? (
        <div className="grid gap-2 rounded-md bg-zinc-50 p-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-600">{dateLabel}</span>
            <DateTimeInput key={followDefault} name="followUpDate" defaultValue={followDefault} required={needsDate} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-600">Titel der Wiedervorlage (optional)</span>
            <input name="followUpTitle" className={inputCls} placeholder="wird automatisch erzeugt" />
          </label>
          <div className="flex flex-wrap gap-1 sm:col-span-2">
            {[
              ["Morgen", 1],
              ["In 3 Tagen", 3],
              ["In 1 Woche", 7],
              ["In 2 Wochen", 14],
              ["In 1 Monat", 30],
            ].map(([l, d]) => (
              <button key={l} type="button" className={btn.ghost} onClick={() => setFollowDefault(quickDate(d as number))}>
                {l}
              </button>
            ))}
            {!needsDate && (
              <button type="button" className={cx(btn.ghost, "ml-auto")} onClick={() => setFollowUp(false)}>
                Keine Wiedervorlage
              </button>
            )}
          </div>
        </div>
      ) : (
        !isBlacklist && (
          <button type="button" className={btn.ghost} onClick={() => setFollowUp(true)}>
            ⏰ + Wiedervorlage setzen
          </button>
        )
      )}

      {!isBlacklist && !blacklisted && (
        <label className="flex flex-wrap items-center gap-2 text-sm text-zinc-600">
          🔒 Lead sperren für
          <select name="blockDays" value={blockDays} onChange={(e) => setBlockDays(e.target.value)} className={cx(inputCls, "w-auto py-1")}>
            <option value="">— keine Sperre —</option>
            {BLOCK_OPTIONS.map((o) => (
              <option key={o.days} value={o.days}>{o.label}</option>
            ))}
          </select>
          {blockDays && <span className="text-xs text-zinc-500">Nach Ablauf erscheint automatisch eine Wiedervorlage.</span>}
        </label>
      )}

      {state?.error && <Alert kind="error">{state.error}</Alert>}
      <div className="flex justify-end">
        <button type="submit" className={isBlacklist ? btn.danger : btn.primary} disabled={pending}>
          {pending ? "Speichern …" : isBlacklist ? "Auf Blacklist setzen" : "Eintrag speichern"}
        </button>
      </div>
    </form>
  );
}
