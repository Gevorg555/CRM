// Merkt sich im Browser, dass bei einem Lead auf "Anrufen" geklickt wurde.
// Nur dann zählt der nächste Eintrag mit Ergebnis als Anruf in der Auswertung.

const key = (leadId: string) => `crm:call:${leadId}`;
/** So lange nach dem Klick zählt ein Eintrag noch als Anruf */
const VALID_MS = 2 * 60 * 60 * 1000;
export const CALL_EVENT = "crm:call";

export function markCall(leadId: string) {
  try {
    localStorage.setItem(key(leadId), String(Date.now()));
  } catch {}
  window.dispatchEvent(new CustomEvent(CALL_EVENT, { detail: leadId }));
}

export function hasRecentCall(leadId: string) {
  try {
    const t = Number(localStorage.getItem(key(leadId)));
    return t > 0 && Date.now() - t < VALID_MS;
  } catch {
    return false;
  }
}

export function clearCall(leadId: string) {
  try {
    localStorage.removeItem(key(leadId));
  } catch {}
}
