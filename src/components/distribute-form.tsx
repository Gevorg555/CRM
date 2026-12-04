"use client";

import { useActionState, useState } from "react";
import { distributeLeads } from "@/app/actions/lists";
import { Alert, btn, cx, inputCls } from "./ui";

export function DistributeForm({
  users,
  count,
  filters,
  today,
}: {
  users: { id: string; name: string }[];
  count: number;
  filters: Record<string, string>;
  today: string;
}) {
  const [state, action, pending] = useActionState(distributeLeads, undefined);
  const [picked, setPicked] = useState<string[]>([]);
  const [limit, setLimit] = useState("");
  const total = Math.min(count, Number(limit) || count);
  const per = picked.length ? Math.ceil(total / picked.length) : 0;

  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(`${total} Leads auf ${picked.length} Person(en) verteilen?`)) e.preventDefault();
      }}
      className="space-y-4"
    >
      {Object.entries(filters).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-xs font-medium text-zinc-600">Name der Liste</span>
          <input name="name" required placeholder="z. B. Reaktivierung Verlorene Q3" className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-zinc-600">Fällig ab</span>
          <input name="due" type="date" required defaultValue={today} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-zinc-600">Anzahl (leer = alle {count})</span>
          <input
            name="limit"
            type="number"
            min={1}
            max={count}
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            placeholder={String(count)}
            className={inputCls}
          />
        </label>
      </div>

      <div>
        <div className="mb-1 text-xs font-medium text-zinc-600">An wen? (gleichmäßig reihum verteilt)</div>
        <div className="flex flex-wrap gap-2">
          {users.map((u) => {
            const on = picked.includes(u.id);
            return (
              <label
                key={u.id}
                className={cx(
                  "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm",
                  on ? "border-indigo-500 bg-indigo-50 text-indigo-800" : "border-zinc-300 text-zinc-700 hover:bg-zinc-50",
                )}
              >
                <input
                  type="checkbox"
                  name="users"
                  value={u.id}
                  checked={on}
                  onChange={(e) => setPicked((p) => (e.target.checked ? [...p, u.id] : p.filter((x) => x !== u.id)))}
                  className="accent-indigo-600"
                />
                {u.name}
              </label>
            );
          })}
        </div>
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="transferOwner" defaultChecked className="mt-0.5 accent-indigo-600" />
        <span>
          Person wird auch <b>Zuständig</b> für den Lead
          <span className="block text-xs text-zinc-500">
            Abhaken, wenn z. B. jemand nur vorqualifiziert und die Leads danach bei jemand anderem bleiben sollen.
          </span>
        </span>
      </label>

      {state?.error && <Alert kind="error">{state.error}</Alert>}
      {state?.message && <Alert kind="ok">✓ {state.message}</Alert>}

      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-zinc-600">
          {picked.length ? (
            <>
              <b>{total}</b> Leads → ca. <b>{per}</b> pro Person
            </>
          ) : (
            "Noch niemand ausgewählt"
          )}
        </span>
        <button className={btn.primary} disabled={pending || !picked.length || count === 0}>
          {pending ? "Verteile …" : "Leads verteilen"}
        </button>
      </div>
    </form>
  );
}
