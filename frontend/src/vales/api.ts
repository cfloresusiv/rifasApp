// Cliente del módulo de vales. Misma origen: en Cloudflare Pages la API vive en /api/vales.

export class ValesError extends Error {
  status: number;
  data: unknown;
  constructor(status: number, message: string, data: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

type CallOptions = {
  method?: "GET" | "POST";
  body?: unknown;
  adminKey?: string | null;
  staffKey?: string | null;
  device?: string;
};

export async function valesApi<T>(path: string, opts: CallOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.adminKey) headers["X-Admin-Key"] = opts.adminKey;
  if (opts.staffKey) headers["X-Staff-Key"] = opts.staffKey;
  if (opts.device) headers["X-Device"] = opts.device;

  let res: Response;
  try {
    res = await fetch(`/api/vales/${path}`, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ValesError(0, "Sin conexión. Revisa el internet e intenta de nuevo.", null);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (data as { error?: string }).error ?? `Error ${res.status}`;
    throw new ValesError(res.status, message, data);
  }
  return data as T;
}

export type ProductStatus = {
  id: string;
  name: string;
  emoji: string;
  qty: number;
  used: number;
  remaining: number;
  lastAt: string | null;
};

export type Product = { id: string; name: string; emoji: string; qty: number };

export type EventInfo = {
  id: string;
  name: string;
  orgName: string | null;
  eventDate: string | null;
  status: "active" | "closed";
  createdAt: string;
  publicCode?: string;
  type?: string | null;
  perDeviceLimit?: number;
};

export type Stats = {
  participants: number;
  kids?: number;
  products: { id: string; name: string; emoji: string; total: number; delivered: number; remaining: number }[];
};

export type AdminParticipant = {
  id: string;
  name: string;
  group: string | null;
  status: "active" | "revoked";
  token: string;
  printCode: string;
  deviceBound: boolean;
  deviceBoundAt: string | null;
  units: number;
  phone: string | null;
  invitedAt: string | null;
  openedAt: string | null;
  otherDeviceAt: string | null;
  products: ProductStatus[];
};

export type Activity = {
  id: string;
  participant: string;
  product: string;
  emoji: string;
  method: "qr" | "print" | "manual" | "self";
  station: string | null;
  at: string;
};

export type AdminOverview = {
  event: EventInfo;
  products: Product[];
  stats: Stats;
  participants: AdminParticipant[];
  activity: Activity[];
};

export type StaffOverview = { event: EventInfo; products: Product[]; stats: Stats };

export type RedeemResponse = {
  result: "ok" | "already" | "expired" | "invalid" | "revoked" | "wrong_event" | "closed" | "unknown_product";
  participant?: { id?: string; name: string; group: string | null };
  product?: { id: string; name: string; emoji: string };
  method?: "qr" | "print" | "manual";
  redemptionId?: string;
  remaining?: number;
  qty?: number;
  lastAt?: string | null;
  lastStation?: string | null;
  undoUntil?: string;
};

export type PublicVale = {
  event: { name: string; orgName: string | null; eventDate: string | null; status: string };
  participant: { name: string; group: string | null };
  serverTime: string;
  locked: boolean;
  status?: "active" | "revoked";
  participantId?: string;
  qrKey?: string;
  products?: ProductStatus[];
};

export type SelfInfo = {
  event: { id: string; name: string; orgName: string | null; eventDate: string | null; status: "active" | "closed" };
  products: Product[];
  stats: Stats;
  serverTime: string;
};

export type HouseInfo = {
  event: { id: string; name: string; orgName: string | null; eventDate: string | null; status: "active" | "closed" };
  house: { id: string; name: string; units: number; printCode: string; status: "active" | "revoked" };
  locked: boolean;
  products?: ProductStatus[];
  serverTime: string;
};

export type ClaimResponse = {
  result: "ok" | "already" | "closed" | "revoked" | "invalid" | "unknown_product" | "use_link" | "wrong_qr" | "locked";
  participant?: { id: string; name: string; group: string | null };
  product?: { id: string; name: string; emoji: string };
  redemptionId?: string;
  at?: string;
  count?: number;
  remaining?: number;
  qty?: number;
  lastAt?: string | null;
  serverTime: string;
};
