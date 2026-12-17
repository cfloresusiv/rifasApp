// Casas del condominio: cada una con su cantidad de niños (= vales) y el teléfono al que se invita.

export type HouseDraft = { name: string; units: number; phone: string | null };

/** Teléfono a dígitos con código de país (Chile por defecto): "9 1234 5678" → "56912345678". */
export function normalizePhone(raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 8) d = `569${d}`; // celular chileno sin el 9 inicial
  else if (d.length === 9 && d.startsWith("9")) d = `56${d}`;
  return d.length >= 10 && d.length <= 15 ? d : null;
}

/** "56912345678" → "+56 9 1234 5678". */
export function formatPhone(d: string | null): string {
  if (!d) return "";
  if (d.startsWith("569") && d.length === 11) return `+56 9 ${d.slice(3, 7)} ${d.slice(7)}`;
  return `+${d}`;
}

/**
 * Una casa por línea: nombre, niños y teléfono, con espacios, comas, punto y coma o tabulaciones
 * (pegado desde Excel). "1B 3 +56 9 1234 5678", "Casa 2; 4; 9 8765 4321", "Casa 3, 2".
 * Sin número de niños queda 1.
 */
export function parseHouses(text: string): { houses: HouseDraft[]; repeated: number; badPhones: string[] } {
  const seen = new Set<string>();
  const houses: HouseDraft[] = [];
  const badPhones: string[] = [];
  let repeated = 0;
  const isNum = (t: string) => /^\+?[\d().-]+$/.test(t) && /\d/.test(t);
  const digits = (ts: string[]) => ts.join("").replace(/\D/g, "");
  for (const raw of text.split(/\r?\n/)) {
    const tokens = raw.split(/[\s;,|]+/).filter(Boolean);
    if (!tokens.length) continue;
    // Teléfono: grupos de números al final que juntos suman 8 o más dígitos.
    let phoneTokens: string[] = [];
    let k = tokens.length;
    while (k > 0 && isNum(tokens[k - 1]) && digits(phoneTokens).length < 8) phoneTokens = [tokens[--k], ...phoneTokens];
    if (digits(phoneTokens).length >= 8) {
      if (k > 0 && digits(phoneTokens).length === 8 && tokens[k - 1] === "9") phoneTokens = [tokens[--k], ...phoneTokens];
      if (k > 0 && /^\+?56$/.test(tokens[k - 1])) phoneTokens = [tokens[--k], ...phoneTokens];
    } else {
      k = tokens.length;
      phoneTokens = [];
    }
    let phone: string | null = null;
    if (phoneTokens.length) {
      phone = normalizePhone(phoneTokens.join(""));
      if (!phone) badPhones.push(phoneTokens.join(" "));
    }
    const rest = tokens.slice(0, k);
    let units = 1;
    if (rest.length > 1 && /^\d{1,2}$/.test(rest[rest.length - 1])) units = Math.min(30, Math.max(1, Number(rest.pop())));
    else if (rest.length > 2 && /^(niñ[oa]s?|hijos?|vales?)$/i.test(rest[rest.length - 1]) && /^\d{1,2}$/.test(rest[rest.length - 2])) {
      rest.pop();
      units = Math.min(30, Math.max(1, Number(rest.pop())));
    }
    const name = rest.join(" ").trim().slice(0, 80);
    if (!name) continue;
    const key = name.toLocaleLowerCase("es");
    if (seen.has(key)) {
      repeated++;
      continue;
    }
    seen.add(key);
    houses.push({ name, units, phone });
  }
  return { houses, repeated, badPhones };
}

/** "1B" → "Casa 1B"; si ya dice casa, queda igual. */
export const houseLabel = (name: string) => (/^casa\b/i.test(name.trim()) ? name.trim() : `Casa ${name.trim()}`);

export const houseLink = (token: string) => `${window.location.origin}/h/${token}`;

export function houseInviteMessage(opts: { eventName: string; house: string; units: number; what: string; link: string }) {
  const vales = opts.units === 1 ? "1 vale" : `${opts.units} vales`;
  return (
    `Hola 👋 La ${houseLabel(opts.house)} está invitada a ${opts.eventName}. Tienen ${vales} de ${opts.what}.\n\n` +
    `Este es su link personal (ábranlo siempre desde este teléfono):\n${opts.link}\n\n` +
    `En el mesón, abran el link, toquen "Escanear QR del mesón", elijan cuántos retiran y muestren la pantalla verde a quien entrega. ` +
    `No hay que descargar nada.`
  );
}

/** Abre WhatsApp en el chat de ese número con el mensaje escrito. */
export const whatsappTo = (phone: string, text: string) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;

/** Dónde guarda este navegador el link personal de su casa para cada evento. */
export const houseKey = (eventId: string) => `vales:house:${eventId}`;
