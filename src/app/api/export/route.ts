import Papa from "papaparse";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { endOfTodayBerlin, fmtDate, startOfTodayBerlin } from "@/lib/format";
import { AGE_LABELS, COLOR_LABELS, CORE_BUSINESS_LABELS, SOURCE_LABELS, STATUS_LABELS } from "@/lib/labels";
import { leadWhere } from "@/lib/lead-filter";

export async function GET(req: Request) {
  if (!(await getCurrentUser())) return new Response("Nicht angemeldet", { status: 401 });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  // Blacklist wird nur exportiert, wenn ausdrücklich danach gefiltert wurde
  const where = leadWhere(sp, { start: startOfTodayBerlin(), end: endOfTodayBerlin() });

  const leads = await prisma.lead.findMany({
    where,
    orderBy: { company: "asc" },
    include: {
      owner: { select: { name: true } },
      _count: { select: { activities: { where: { type: "KONTAKTIERT" } } } },
    },
  });

  const csv = Papa.unparse(
    leads.map((l) => ({
      Firma: l.company ?? "",
      Vorname: l.firstName ?? "",
      Nachname: l.lastName ?? "",
      Position: l.position ?? "",
      Telefon: l.phone ?? "",
      "E-Mail": l.email ?? "",
      "2. Ansprechpartner": [l.contact2FirstName, l.contact2LastName].filter(Boolean).join(" "),
      "2. Position": l.contact2Position ?? "",
      "2. Telefon": l.contact2Phone ?? "",
      "2. E-Mail": l.contact2Email ?? "",
      Website: l.website ?? "",
      Straße: l.street ?? "",
      PLZ: l.zip ?? "",
      Ort: l.city ?? "",
      Quelle: l.source ? SOURCE_LABELS[l.source] : "",
      "Quelle Details": l.sourceDetail ?? "",
      Status: STATUS_LABELS[l.status],
      "Status seit": fmtDate(l.statusChangedAt),
      "Letzter Kontakt": l.lastContactAt ? fmtDate(l.lastContactAt) : "",
      Kerngeschäft: l.coreBusiness.map((c) => CORE_BUSINESS_LABELS[c]).join(", "),
      Mitarbeiter: l.employeeCount ?? "",
      Objekte: l.propertyCount ?? "",
      Einheiten: l.unitCount ?? "",
      Alter: l.ageRange ? AGE_LABELS[l.ageRange] : "",
      Farbtyp: l.colorType ? COLOR_LABELS[l.colorType] : "",
      "Gesperrt bis": l.blockedUntil ? fmtDate(l.blockedUntil) : "",
      Zuständig: l.owner?.name ?? "",
      Kontaktversuche: l._count.activities,
      "Angelegt am": fmtDate(l.createdAt),
    })),
    { delimiter: ";" },
  );

  // BOM, damit Excel Umlaute korrekt anzeigt
  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
