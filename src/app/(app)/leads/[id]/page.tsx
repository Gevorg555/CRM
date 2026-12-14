import type { ContactOutcome } from "@prisma/client";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addActivity, blockLead, deleteActivity, deleteLead, unblockLead } from "@/app/actions/leads";
import { saveAppointmentResult } from "@/app/actions/appointments";
import { AppointmentResultForm } from "@/components/appointment-result-form";
import { CallLink } from "@/components/call-link";
import { LeadWorkspace } from "@/components/lead-workspace";
import { ConfirmSubmit } from "@/components/submit-button";
import { TaskList } from "@/components/task-list";
import { ButtonLink, Card, btn, cx } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { endOfTodayBerlin, fmtDate, fmtDateTime, fmtDue, leadName, personName } from "@/lib/format";
import {
  ACTIVITY_ICONS,
  ACTIVITY_LABELS,
  AGE_LABELS,
  APPOINTMENT_LABELS,
  BLOCK_OPTIONS,
  COLOR_DOTS,
  COLOR_HINTS,
  COLOR_LABELS,
  CORE_BUSINESS_LABELS,
  NEXT_LABELS,
  OUTCOME_LABELS,
  RESULT_LABELS,
  SOURCE_LABELS,
} from "@/lib/labels";
import { contactState } from "@/lib/contact";
import { phoneHref } from "@/lib/normalize";

export const dynamic = "force-dynamic";

/** Zeile in der Detail-Karte – leere Felder werden gar nicht angezeigt. */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  if (children === null || children === undefined || children === false || children === "") return null;
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function OutcomeChip({ k }: { k: ContactOutcome }) {
  return (
    <span
      className={cx(
        "rounded px-1.5 py-0.5 text-xs font-medium",
        k.startsWith("TERMIN")
          ? "bg-emerald-100 text-emerald-800"
          : k === "KEIN_INTERESSE" || k === "BLACKLIST"
            ? "bg-red-100 text-red-700"
            : "bg-zinc-100 text-zinc-700",
      )}
    >
      {OUTCOME_LABELS[k]}
    </span>
  );
}

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const [lead, users] = await Promise.all([
    prisma.lead.findUnique({
      where: { id },
      include: {
        owner: { select: { name: true } },
        activities: { orderBy: { createdAt: "desc" }, include: { user: { select: { name: true } } } },
        tasks: {
          where: { done: false },
          orderBy: { dueDate: "asc" },
          include: { assignee: { select: { name: true } }, appointment: { select: { id: true } } },
        },
        appointments: { orderBy: { scheduledAt: "desc" }, include: { bookedBy: { select: { name: true } } } },
      },
    }),
    prisma.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  if (!lead) notFound();

  const contactAttempts = lead.activities.filter((a) => a.type === "KONTAKTIERT").length;
  const contact = contactState(lead);
  const entryCount = lead.activities.filter((a) => a.type !== "STATUS").length;
  // Heute oder früher fällige offene Aufgaben – werden beim Speichern (optional) erledigt
  const endToday = endOfTodayBerlin();
  // Termin-Aufgaben (QC/SC) werden über das Termin-Ergebnis erledigt, nicht über den Haken
  const dueTasks = lead.tasks
    .filter((t) => t.dueDate <= endToday && !t.appointment)
    .map((t) => ({ id: t.id, title: t.title, due: fmtDue(t.dueDate), assignee: t.assignee?.name ?? "—", mine: t.assigneeId === user.id }));
  const pendingAppointments = lead.appointments.filter((a) => !a.result && a.scheduledAt <= endToday);
  const icpFilled =
    lead.coreBusiness.length > 0 || lead.employeeCount != null || lead.propertyCount != null || lead.unitCount != null || !!lead.ageRange || !!lead.colorType;
  const website = lead.website && (lead.website.startsWith("http") ? lead.website : `https://${lead.website}`);
  const withPosition = (name: string, position: string | null) => (name ? `${name}${position ? `, ${position}` : ""}` : null);
  const contact2Name = personName({ firstName: lead.contact2FirstName, lastName: lead.contact2LastName });
  const people = [
    lead.company ? withPosition(personName(lead), lead.position) : null,
    withPosition(contact2Name, lead.contact2Position),
  ].filter(Boolean);
  const canContact = contact.kind === "ok";

  return (
    <>
      <div className="mb-2 text-sm">
        <Link href="/leads" className="text-zinc-500 hover:text-zinc-800">← Alle Leads</Link>
      </div>

      <LeadWorkspace
        header={
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{leadName(lead)}</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {people.length > 0 && <span className="text-zinc-700">{people.join(" · ")} · </span>}
            {contactAttempts} Kontaktversuch{contactAttempts === 1 ? "" : "e"} · angelegt {fmtDate(lead.createdAt)}
          </p>
          {/* Schnellaktionen – gesperrt bei Blacklist/Sperre */}
          <div className="mt-3 flex flex-wrap gap-2">
            {contact.kind === "ok" ? (
              <>
                {lead.phone && (
                  <CallLink leadId={lead.id} href={phoneHref(lead.phone)} className={btn.primary}>
                    📞 {lead.phone}
                  </CallLink>
                )}
                {lead.email && <a href={`mailto:${lead.email}`} className={btn.secondary}>✉️ {lead.email}</a>}
              </>
            ) : (
              <>
                {lead.phone && <span className={cx(btn.secondary, "cursor-not-allowed opacity-60")}>📞 {lead.phone}</span>}
                {lead.email && <span className={cx(btn.secondary, "cursor-not-allowed opacity-60")}>✉️ {lead.email}</span>}
              </>
            )}
            {website && (
              <a href={website} target="_blank" rel="noreferrer" className={btn.secondary}>
                🌐 {lead.website!.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "")}
              </a>
            )}
          </div>
        </div>
        }
        actions={
          <>
          <ButtonLink href={`/leads/${lead.id}/edit`} variant="secondary">Bearbeiten</ButtonLink>
          <form action={deleteLead}>
            <input type="hidden" name="id" value={lead.id} />
            <ConfirmSubmit message="Lead inkl. aller Notizen und Wiedervorlagen endgültig löschen?" className={btn.danger}>
              Löschen
            </ConfirmSubmit>
          </form>
          </>
        }
        banners={
          <>
      {contact.kind === "blacklist" && (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          ⛔ <b>Blacklist:</b> Dieser Kontakt möchte nicht mehr kontaktiert werden. Keine Anrufe, keine E-Mails.
        </div>
      )}
      {contact.kind === "blocked" && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>🔒 <b>Gesperrt bis {fmtDate(contact.until)}</b> – bis dahin nicht kontaktieren. Danach erscheint automatisch eine Wiedervorlage.</span>
          <form action={unblockLead}>
            <input type="hidden" name="id" value={lead.id} />
            <button className="text-xs font-medium underline">Sperre aufheben</button>
          </form>
        </div>
      )}
          </>
        }
        action={addActivity.bind(null, lead.id)}
        leadId={lead.id}
        status={lead.status}
        blacklisted={contact.kind === "blacklist"}
        users={users}
        defaultAssignee={lead.ownerId ?? user.id}
        dueTasks={dueTasks}
        blockMenu={
          contact.kind === "ok" && (
            <details className="relative">
              <summary className={cx(btn.ghost, "cursor-pointer list-none")}>🔒 Sperren</summary>
              <div className="absolute right-0 z-10 mt-1 w-44 rounded-md border border-zinc-200 bg-white p-1 shadow-lg">
                {BLOCK_OPTIONS.map((o) => (
                  <form key={o.days} action={blockLead}>
                    <input type="hidden" name="id" value={lead.id} />
                    <input type="hidden" name="days" value={o.days} />
                    <button className="w-full rounded px-3 py-1.5 text-left text-sm hover:bg-zinc-100">für {o.label}</button>
                  </form>
                ))}
              </div>
            </details>
          )
        }
        top={
          pendingAppointments.length > 0 && (
            <div className="space-y-3">
              {pendingAppointments.map((a) => (
                <AppointmentResultForm
                  key={a.id}
                  action={saveAppointmentResult.bind(null, a.id)}
                  type={a.type}
                  title={`${APPOINTMENT_LABELS[a.type]} am ${fmtDue(a.scheduledAt)}${a.bookedBy ? ` · gelegt von ${a.bookedBy.name}` : ""}`}
                />
              ))}
            </div>
          )
        }
        history={
          <Card title={`Verlauf (${entryCount})`}>
            {lead.activities.length === 0 ? (
              <p className="text-sm text-zinc-500">Noch keine Einträge.</p>
            ) : (
              <ol className="relative space-y-4 border-l border-zinc-200 pl-6">
                {lead.activities.map((a) =>
                  a.type === "STATUS" ? (
                    <li key={a.id} className="relative text-xs text-zinc-400">
                      <span className="absolute -left-[1.72rem] top-1 h-2 w-2 rounded-full bg-zinc-300" />
                      {a.note} · {fmtDateTime(a.createdAt)} · {a.user?.name ?? "—"}
                    </li>
                  ) : (
                    <li key={a.id} className="group relative">
                      <span className="absolute -left-[2.05rem] flex h-6 w-6 items-center justify-center rounded-full border border-zinc-200 bg-white text-xs">
                        {ACTIVITY_ICONS[a.type]}
                      </span>
                      <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                        {a.reach && <OutcomeChip k={a.reach} />}
                        {a.outcome && <OutcomeChip k={a.outcome} />}
                        {!a.reach && !a.outcome && <span className="font-medium">{ACTIVITY_LABELS[a.type]}</span>}
                        {a.type === "NOTIZ" && (a.reach || a.outcome) && (
                          <span className="text-xs text-zinc-500" title="Ohne Klick auf Anrufen erfasst – zählt nicht als Anruf">Nachtrag</span>
                        )}
                        <span className="text-xs text-zinc-400">
                          {fmtDateTime(a.createdAt)} · {a.user?.name ?? "—"}
                        </span>
                        <form action={deleteActivity} className="ml-auto opacity-0 group-hover:opacity-100">
                          <input type="hidden" name="id" value={a.id} />
                          <ConfirmSubmit message="Eintrag löschen?" className="text-xs text-zinc-400 hover:text-red-600">
                            löschen
                          </ConfirmSubmit>
                        </form>
                      </div>
                      {a.note && <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-700">{a.note}</p>}
                    </li>
                  ),
                )}
              </ol>
            )}
          </Card>
        }
        aside={
          <>
            {lead.tasks.length > 0 && (
              <Card title={`Offene Aufgaben (${lead.tasks.length})`}>
                <TaskList tasks={lead.tasks} showAssignee />
              </Card>
            )}

            {lead.appointments.length > 0 && (
              <Card title="Termine">
                <ul className="divide-y divide-zinc-100 text-sm">
                  {lead.appointments.map((a) => (
                    <li key={a.id} className="py-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium">{a.type}</span>
                        <span className="text-xs text-zinc-500">{fmtDue(a.scheduledAt)}</span>
                      </div>
                      <div className="text-xs text-zinc-500">
                        {a.result ? (
                          <span className={cx(a.result === "GEFUEHRT" ? "text-emerald-700" : "text-red-600")}>
                            {RESULT_LABELS[a.result]}
                            {a.next && ` → ${NEXT_LABELS[a.next]}`}
                          </span>
                        ) : a.scheduledAt <= endToday ? (
                          <span className="text-amber-700">Ergebnis fehlt</span>
                        ) : (
                          "geplant"
                        )}
                        {a.bookedBy && ` · gelegt von ${a.bookedBy.name}`}
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <Card title="Details" actions={<Link href={`/leads/${lead.id}/edit`} className="text-xs text-indigo-600 hover:underline">bearbeiten</Link>}>
              <dl className="divide-y divide-zinc-100">
                <Row label="2. Kontakt">
                  {(contact2Name || lead.contact2Position || lead.contact2Phone || lead.contact2Email) && (
                    <>
                      {[contact2Name, lead.contact2Position].filter(Boolean).join(", ")}
                      {lead.contact2Phone && (
                        <div>
                          {canContact ? (
                            <CallLink leadId={lead.id} href={phoneHref(lead.contact2Phone)} className="text-indigo-600 hover:underline">
                              📞 {lead.contact2Phone}
                            </CallLink>
                          ) : (
                            <span className="text-zinc-400">📞 {lead.contact2Phone}</span>
                          )}
                        </div>
                      )}
                      {lead.contact2Email && (
                        <div>
                          {canContact ? (
                            <a href={`mailto:${lead.contact2Email}`} className="break-all text-indigo-600 hover:underline">✉️ {lead.contact2Email}</a>
                          ) : (
                            <span className="text-zinc-400">✉️ {lead.contact2Email}</span>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </Row>
                <Row label="Adresse">
                  {(lead.street || lead.zip || lead.city) && (
                    <>
                      {lead.street}
                      {lead.street && <br />}
                      {[lead.zip, lead.city].filter(Boolean).join(" ")}
                    </>
                  )}
                </Row>
                <Row label="Quelle">
                  {lead.source && [SOURCE_LABELS[lead.source], lead.sourceDetail].filter(Boolean).join(" · ")}
                </Row>
                <Row label="Zuständig">{lead.owner?.name ?? <span className="text-zinc-400">niemand</span>}</Row>
                <Row label="Kerngeschäft">
                  {lead.coreBusiness.length > 0 && lead.coreBusiness.map((c) => CORE_BUSINESS_LABELS[c]).join(", ")}
                </Row>
                <Row label="Mitarbeiter">{lead.employeeCount?.toLocaleString("de-DE")}</Row>
                <Row label="Verw. Objekte">{lead.propertyCount?.toLocaleString("de-DE")}</Row>
                <Row label="Einheiten">{lead.unitCount?.toLocaleString("de-DE")}</Row>
                <Row label="Alter (gesch.)">{lead.ageRange && AGE_LABELS[lead.ageRange]}</Row>
                <Row label="Farbtyp">
                  {lead.colorType && (
                    <span className="inline-flex items-center gap-2" title={COLOR_HINTS[lead.colorType]}>
                      <span className={cx("h-3 w-3 rounded-full", COLOR_DOTS[lead.colorType])} />
                      {COLOR_LABELS[lead.colorType]}
                    </span>
                  )}
                </Row>
              </dl>
              {!icpFilled && (
                <p className="mt-2 border-t border-zinc-100 pt-2 text-xs text-zinc-400">
                  Rahmeninfos (Kerngeschäft, Größe, Alter, Farbtyp) fehlen noch –{" "}
                  <Link href={`/leads/${lead.id}/edit`} className="text-indigo-600 hover:underline">ergänzen</Link>
                </p>
              )}
            </Card>
          </>
        }
      />
    </>
  );
}
