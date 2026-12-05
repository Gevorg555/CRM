"use client";

import type { ContactOutcome, LeadStatus } from "@prisma/client";
import Link from "next/link";
import { type ReactNode, useActionState, useEffect, useState, useTransition } from "react";
import type { ActivityFormState } from "@/app/actions/leads";
import { OUTCOME_LABELS, OUTCOMES_NEED_DATE, entries } from "@/lib/labels";
import { quickDate } from "./datetime-input";
import { StatusBar } from "./status-bar";
import { Alert, Card, btn, cx, inputCls } from "./ui";

type User = { id: string; name: string };

const QUICK = [
  { key: "1", label: "Morgen", days: 1 },
  { key: "3", label: "3 Tage", days: 3 },
  { key: "7", label: "1 Woche", days: 7 },
  { key: "14", label: "2 Wochen", days: 14 },
  { key: "30", label: "1 Monat", days: 30 },
] as const;

export type DueTask = { id: string; title: string; due: string; assignee: string; mine: boolean };

/**
 * Arbeitsbereich der Lead-Seite: Pipeline-Leiste + Eintrag-Formular.
 * Alles (Phase, Ergebnis, Notiz, Wiedervorlage, Aufgabe erledigt) wird mit EINEM Klick gespeichert.
 */
export function LeadWorkspace(props: {
  action: (s: ActivityFormState, fd: FormData) => Promise<ActivityFormState>;
  status: LeadStatus;
  blacklisted?: boolean;
  users: User[];
  defaultAssignee: string;
  dueTasks: DueTask[];
  blockMenu?: ReactNode;
  header: ReactNode;
  actions: ReactNode;
  banners?: ReactNode;
  history: ReactNode;
  aside: ReactNode;
}) {
  const [state, formAction] = useActionState(props.action, undefined);
  // Nach erfolgreichem Speichern alles neu aufbauen (leeren, Entwurf verwerfen)
  return <Inner key={state?.ok ?? 0} {...props} state={state} formAction={formAction} />;
}

function Inner({
  state,
  formAction,
  status,
  blacklisted,
  users,
  defaultAssignee,
  dueTasks,
  blockMenu,
  header,
  actions,
  banners,
  history,
  aside,
}: Omit<Parameters<typeof LeadWorkspace>[0], "action"> & {
  state: ActivityFormState;
  formAction: (fd: FormData) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [outcome, setOutcome] = useState<ContactOutcome | "">("");
  const [when, setWhen] = useState<string>(""); // "" = keine, "1"/"3"/… = Schnellwahl, "custom" = Datum
  const [custom, setCustom] = useState(quickDate(7));
  const [clientError, setClientError] = useState("");
  const [draft, setDraft] = useState<LeadStatus | null>(null);
  const [note, setNote] = useState("");
  const [complete, setComplete] = useState<string[]>(dueTasks.filter((t) => t.mine).map((t) => t.id));
  useUnsavedWarning(!!(draft || outcome || note.trim() || when));

  const isBlacklist = outcome === "BLACKLIST" || draft === "BLACKLIST";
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

  const form = (
    <form
      id="entry-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!outcome && !note.trim() && !draft) {
          setClientError("Bitte ein Ergebnis wählen, eine Notiz eingeben oder oben eine Phase anklicken");
          return;
        }
        if (needsDate && !iso && !isBlacklist) {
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
      <input type="hidden" name="newStatus" value={draft ?? ""} />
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

      {!draft && outcome === "TERMIN_CLOSING" && <Alert kind="warn">Der Lead wird auf <b>Zweitgespräch (SC)</b> gesetzt.</Alert>}
      {!draft && outcome === "TERMIN_SETTING" && (
        <Alert kind="warn">Der Lead wird auf <b>Erstgespräch (QC)</b> gesetzt (falls er noch davor steht).</Alert>
      )}
      {isBlacklist && (
        <Alert kind="error">
          Der Lead wird auf die <b>Blacklist</b> gesetzt: keine Anrufe/E-Mails mehr, offene Wiedervorlagen werden gelöscht.
        </Alert>
      )}
      {!draft && outcome === "KEIN_INTERESSE" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="markLost" defaultChecked className="accent-indigo-600" />
          Lead als <b>Verloren</b> markieren
        </label>
      )}

      <textarea
        name="note"
        rows={3}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={outcome ? "Notiz zum Gespräch …" : "Notiz …"}
        className={inputCls}
      />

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

    </form>
  );

  const saveLabel = pending
    ? "Speichern …"
    : isBlacklist
      ? "Auf Blacklist setzen"
      : complete.length && dueTasks.length
        ? "Speichern & Aufgabe erledigt"
        : "Speichern";

  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        {header}
        <div className="flex flex-col items-end gap-2">
          <div className="flex flex-wrap justify-end gap-2">
            {actions}
            <button type="submit" form="entry-form" className={isBlacklist ? btn.danger : btn.primary} disabled={pending}>
              {saveLabel}
            </button>
          </div>
          {dueTasks.length > 0 && !isBlacklist && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-sm">
              {dueTasks.map((t) => (
                <label key={t.id} className="flex items-center gap-2 py-0.5">
                  <input
                    type="checkbox"
                    form="entry-form"
                    name="completeTask"
                    value={t.id}
                    checked={complete.includes(t.id)}
                    onChange={(e) => setComplete((c) => (e.target.checked ? [...c, t.id] : c.filter((x) => x !== t.id)))}
                    className="accent-emerald-600"
                  />
                  <span>{t.title} erledigen</span>
                  <span className="text-xs text-zinc-500">
                    {t.due}
                    {!t.mine && ` · ${t.assignee}`}
                  </span>
                </label>
              ))}
            </div>
          )}
          {(clientError || state?.error) && <Alert kind="error">{clientError || state?.error}</Alert>}
          {state?.ok && (
            <div className="flex flex-wrap items-center justify-end gap-2 text-sm text-emerald-700">
              <span>
                ✓ Gespeichert{state.completed ? ` · ${state.completed === 1 ? "Aufgabe" : `${state.completed} Aufgaben`} erledigt` : ""}
                {state.completed && !state.nextLeadId ? " · keine weiteren fälligen Aufgaben 🎉" : ""}
              </span>
              {state.nextLeadId && (
                <Link href={`/leads/${state.nextLeadId}`} className={btn.primary}>
                  Nächster Lead →
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
      {banners}

      <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border border-zinc-200 bg-white px-4 py-3 shadow-sm">
        <StatusBar
          status={status}
          draft={draft}
          onDraft={(s) => {
            setDraft(s);
            setClientError("");
          }}
        />
        {blockMenu}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Card title="Neuer Eintrag">
            {form}
          </Card>
          {history}
        </div>
        <div className="space-y-6">{aside}</div>
      </div>
    </>
  );
}

/** Warnt beim Verlassen der Seite, solange etwas Ungespeichertes erfasst ist. */
function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const msg = "Du hast ungespeicherte Änderungen. Seite trotzdem verlassen?";
    const beforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = msg;
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!a || a.getAttribute("target") === "_blank") return;
      const href = a.getAttribute("href") ?? "";
      if (href.startsWith("tel:") || href.startsWith("mailto:") || href.startsWith("#")) return;
      if (!confirm(msg)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);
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
