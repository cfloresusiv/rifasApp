// Utilidades criptográficas para vales (Web Crypto: funciona en Workers y en Node 22).

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
// Sin 0/O, 1/I/L para que el código impreso se pueda dictar y tipear sin errores.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Ventana de rotación del QR digital, en milisegundos. */
export const QR_WINDOW_MS = 15_000;
/** Ventanas de tolerancia hacia atrás/adelante (reloj del teléfono desfasado). */
export const QR_WINDOW_TOLERANCE = 2;

function randomString(length: number, alphabet: string): string {
  const out: string[] = [];
  // Rechazo de sesgo: solo usamos bytes < múltiplo del largo del alfabeto.
  const limit = 256 - (256 % alphabet.length);
  while (out.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length * 2));
    for (const b of bytes) {
      if (b < limit) out.push(alphabet[b % alphabet.length]);
      if (out.length === length) break;
    }
  }
  return out.join("");
}

export const newId = (len = 12) => randomString(len, BASE62);
export const newSecret = (len = 32) => randomString(len, BASE62);
export const newPrintCode = () => randomString(8, CODE_ALPHABET);

/** Normaliza lo que tipea el mesón: "ab3k-7qpz" → "AB3K7QPZ". */
export function normalizePrintCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function formatPrintCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256Hex(value: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", enc.encode(value)));
}

export async function hmacHex(key: string, message: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", k, enc.encode(message)));
}

/** Comparación en tiempo constante para strings de igual largo. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const qrWindow = (nowMs: number) => Math.floor(nowMs / QR_WINDOW_MS);

/** Firma del QR digital: cambia cada 15 s, así una captura de pantalla deja de servir. */
export async function digitalSignature(qrKey: string, participantId: string, window: number): Promise<string> {
  return (await hmacHex(qrKey, `${participantId}.${window}`)).slice(0, 20);
}

export async function digitalPayload(qrKey: string, participantId: string, nowMs: number): Promise<string> {
  const w = qrWindow(nowMs);
  return `USIVD1:${participantId}:${w}:${await digitalSignature(qrKey, participantId, w)}`;
}

export const printPayload = (eventId: string, printCode: string) => `USIVP1:${eventId}:${printCode}`;

export type ParsedCode =
  | { kind: "digital"; participantId: string; window: number; signature: string }
  | { kind: "print"; eventId: string | null; printCode: string }
  | { kind: "invalid" };

export function parseCode(raw: string): ParsedCode {
  const value = raw.trim();
  const d = /^USIVD1:([0-9A-Za-z]{6,40}):(\d{1,15}):([0-9a-f]{20})$/.exec(value);
  if (d) return { kind: "digital", participantId: d[1], window: Number(d[2]), signature: d[3] };
  const p = /^USIVP1:([0-9A-Za-z]{6,40}):([A-Z0-9]{8})$/.exec(value);
  if (p) return { kind: "print", eventId: p[1], printCode: p[2] };
  const typed = normalizePrintCode(value);
  if (typed.length === 8 && [...typed].every((c) => CODE_ALPHABET.includes(c))) {
    return { kind: "print", eventId: null, printCode: typed };
  }
  return { kind: "invalid" };
}

// ---- Contraseñas (PBKDF2-SHA256; Workers admite hasta 100 000 iteraciones) ----
export const PBKDF2_ITERATIONS = 100_000;

export async function hashPassword(password: string, saltHex?: string): Promise<{ hash: string; salt: string }> {
  const salt = saltHex ?? toHex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  const saltBytes = new Uint8Array(salt.match(/../g)!.map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return { hash: toHex(bits), salt };
}
