// Llaves por evento (organizador y mesón) y el identificador de este teléfono.
// Las llaves llegan en el #fragmento del link: nunca viajan al servidor en la URL ni quedan en logs.

const store = typeof window !== "undefined" ? window.localStorage : null;

function randomId(len: number): string {
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}

export function deviceId(): string {
  const existing = store?.getItem("vales:device");
  if (existing && /^[0-9A-Za-z]{16,64}$/.test(existing)) return existing;
  const id = randomId(24);
  store?.setItem("vales:device", id);
  return id;
}

type Kind = "admin" | "staff";
const keyName = (kind: Kind, eventId: string) => `vales:${kind}:${eventId}`;

/** Lee la llave del #k=… si viene en el link, la guarda y limpia la barra de direcciones. */
export function takeKey(kind: Kind, eventId: string): string | null {
  const match = /(?:^|[#&])k=([0-9A-Za-z]{16,64})/.exec(window.location.hash);
  if (match) {
    store?.setItem(keyName(kind, eventId), match[1]);
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    return match[1];
  }
  return store?.getItem(keyName(kind, eventId)) ?? null;
}

export function saveKey(kind: Kind, eventId: string, key: string) {
  store?.setItem(keyName(kind, eventId), key);
}

export function forgetKey(kind: Kind, eventId: string) {
  store?.removeItem(keyName(kind, eventId));
}

export type SavedEvent = { id: string; name: string; createdAt: string };

export function rememberEvent(e: SavedEvent) {
  const list = savedEvents().filter((x) => x.id !== e.id);
  store?.setItem("vales:events", JSON.stringify([e, ...list].slice(0, 20)));
}

export function savedEvents(): SavedEvent[] {
  try {
    const list = JSON.parse(store?.getItem("vales:events") ?? "[]") as SavedEvent[];
    return list.filter((e) => store?.getItem(keyName("admin", e.id)));
  } catch {
    return [];
  }
}

export const adminLink = (eventId: string, key: string) => `${window.location.origin}/vales/e/${eventId}#k=${key}`;
export const staffLink = (eventId: string, key: string) => `${window.location.origin}/vales/e/${eventId}/meson#k=${key}`;
export const valeLink = (token: string) => `${window.location.origin}/v/${token}`;
export const canjeLink = (code: string) => `${window.location.origin}/c/${code}`;
export const posterPath = (eventId: string) => `/vales/e/${eventId}/afiche`;
