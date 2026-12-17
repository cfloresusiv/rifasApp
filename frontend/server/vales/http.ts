// Piezas compartidas de la API de vales: tipos de D1, errores y utilidades HTTP.

// ---- Tipos mínimos de D1 (los mismos que expone Cloudflare) ----
export interface D1Result<T = unknown> {
  results?: T[];
  meta?: { changes?: number };
}
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}
export interface D1Like {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<D1Result[]>;
}
export interface Env {
  DB: D1Like;
}

// ---- Límites ----
export const LIMITS = {
  participants: 600,
  products: 6,
  qtyPerPerson: 10,
  nameLength: 80,
  undoStaffMs: 2 * 60_000,
  childrenPerDevice: 1,
  maxPerDevice: 10,
  unitsPerParticipant: 30,
};

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

export const cleanText = (value: unknown, max = LIMITS.nameLength): string =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

export const cleanEmoji = (value: unknown): string => {
  const v = typeof value === "string" ? value.trim() : "";
  return v && [...v].length <= 4 ? v : "🎁";
};

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    throw new HttpError(400, "El cuerpo de la solicitud no es JSON válido.");
  }
}

