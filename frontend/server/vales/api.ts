// API del módulo de vales USIV. Corre como Cloudflare Pages Function sobre D1.
// Toda la lógica vive aquí para poder probarla en Node con un D1 de prueba.

import {
  QR_WINDOW_TOLERANCE,
  digitalSignature,
  newId,
  newPrintCode,
  newSecret,
  parseCode,
  qrWindow,
  safeEqual,
  sha256Hex,
} from "./crypto.ts";
import { HttpError, LIMITS, cleanEmoji, cleanText, json, readJson, type D1Statement, type Env } from "./http.ts";
import { authRoutes, sessionUser, type SessionUser } from "./auth.ts";

export type { D1Like, D1Result, D1Statement, Env } from "./http.ts";
export { LIMITS } from "./http.ts";

// ---- Filas ----
interface EventRow {
  id: string;
  name: string;
  org_name: string | null;
  event_date: string | null;
  admin_key_hash: string;
  staff_key_hash: string;
  status: string;
  created_at: string;
  public_code: string | null;
  owner_user_id?: string | null;
  per_device_limit?: number | null;
  event_type?: string | null;
}
interface ProductRow {
  id: string;
  event_id: string;
  name: string;
  emoji: string;
  qty_per_person: number;
  position: number;
}
interface ParticipantRow {
  id: string;
  event_id: string;
  name: string;
  group_name: string | null;
  token: string;
  print_code: string;
  qr_key: string;
  device_id: string | null;
  device_bound_at: string | null;
  status: string;
  created_at: string;
}
interface RedemptionRow {
  id: string;
  event_id: string;
  participant_id: string;
  product_id: string;
  method: string;
  station: string | null;
  created_at: string;
  undone_at: string | null;
  device_id?: string | null;
}

// ---- Acceso ----
type Role = "admin" | "staff";

async function loadEvent(env: Env, eventId: string): Promise<EventRow> {
  const event = await env.DB.prepare("SELECT * FROM vale_events WHERE id = ?").bind(eventId).first<EventRow>();
  if (!event) throw new HttpError(404, "Evento no encontrado.");
  return event;
}

/** Devuelve el rol de quien llama: sesión del dueño del evento (o administrador) o la llave del evento. */
async function authorize(request: Request, env: Env, event: EventRow, needed: Role, now: Date): Promise<Role> {
  const user = await sessionUser(request, env, now);
  if (user && (user.role === "owner" || user.id === event.owner_user_id)) return "admin";
  const adminKey = request.headers.get("X-Admin-Key");
  if (adminKey && safeEqual(await sha256Hex(adminKey), event.admin_key_hash)) return "admin";
  if (needed === "staff") {
    const staffKey = request.headers.get("X-Staff-Key");
    if (staffKey && safeEqual(await sha256Hex(staffKey), event.staff_key_hash)) return "staff";
  }
  throw new HttpError(401, "Llave inválida para este evento.");
}

// ---- Datos derivados ----
async function loadProducts(env: Env, eventId: string): Promise<ProductRow[]> {
  const r = await env.DB.prepare("SELECT * FROM vale_products WHERE event_id = ? ORDER BY position")
    .bind(eventId)
    .all<ProductRow>();
  return r.results ?? [];
}

async function activeRedemptionsFor(env: Env, participantId: string): Promise<RedemptionRow[]> {
  const r = await env.DB.prepare(
    "SELECT * FROM vale_redemptions WHERE participant_id = ? AND undone_at IS NULL ORDER BY created_at",
  )
    .bind(participantId)
    .all<RedemptionRow>();
  return r.results ?? [];
}

function productStatus(products: ProductRow[], redemptions: RedemptionRow[]) {
  return products.map((p) => {
    const used = redemptions.filter((r) => r.product_id === p.id);
    return {
      id: p.id,
      name: p.name,
      emoji: p.emoji,
      qty: p.qty_per_person,
      used: used.length,
      remaining: Math.max(0, p.qty_per_person - used.length),
      lastAt: used.length ? used[used.length - 1].created_at : null,
    };
  });
}

async function eventStats(env: Env, eventId: string, products: ProductRow[]) {
  const people = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM vale_participants WHERE event_id = ? AND status = 'active'",
  )
    .bind(eventId)
    .first<{ n: number }>();
  const counts = await env.DB.prepare(
    `SELECT r.product_id AS product_id, COUNT(*) AS n
       FROM vale_redemptions r JOIN vale_participants p ON p.id = r.participant_id
      WHERE r.event_id = ? AND r.undone_at IS NULL AND p.status = 'active'
      GROUP BY r.product_id`,
  )
    .bind(eventId)
    .all<{ product_id: string; n: number }>();
  const byProduct = new Map((counts.results ?? []).map((c) => [c.product_id, Number(c.n)]));
  const participants = Number(people?.n ?? 0);
  return {
    participants,
    products: products.map((p) => {
      const total = participants * p.qty_per_person;
      const delivered = byProduct.get(p.id) ?? 0;
      return { id: p.id, name: p.name, emoji: p.emoji, total, delivered, remaining: Math.max(0, total - delivered) };
    }),
  };
}

const perDeviceOf = (event: EventRow) =>
  Math.min(LIMITS.maxPerDevice, Math.max(1, Number(event.per_device_limit) || LIMITS.childrenPerDevice));
const cleanPerDevice = (v: unknown) =>
  Math.min(LIMITS.maxPerDevice, Math.max(1, Math.floor(Number(v)) || LIMITS.childrenPerDevice));

const publicEvent = (e: EventRow) => ({
  id: e.id,
  name: e.name,
  orgName: e.org_name,
  eventDate: e.event_date,
  status: e.status,
  createdAt: e.created_at,
  type: e.event_type ?? null,
  perDeviceLimit: perDeviceOf(e),
});

// ---- Participantes ----
function parseParticipants(input: unknown): { name: string; group: string | null }[] {
  if (!Array.isArray(input)) return [];
  const out: { name: string; group: string | null }[] = [];
  for (const item of input) {
    const name = cleanText(typeof item === "string" ? item : (item as { name?: unknown })?.name);
    if (!name) continue;
    const group = typeof item === "object" ? cleanText((item as { group?: unknown })?.group, 40) || null : null;
    out.push({ name, group });
  }
  return out;
}

async function insertParticipants(env: Env, eventId: string, list: { name: string; group: string | null }[], now: string) {
  const existing = await env.DB.prepare("SELECT print_code FROM vale_participants WHERE event_id = ?")
    .bind(eventId)
    .all<{ print_code: string }>();
  const codes = new Set((existing.results ?? []).map((r) => r.print_code));
  const statements: D1Statement[] = [];
  for (const p of list) {
    let code = newPrintCode();
    while (codes.has(code)) code = newPrintCode();
    codes.add(code);
    statements.push(
      env.DB.prepare(
        `INSERT INTO vale_participants (id, event_id, name, group_name, token, print_code, qr_key, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
      ).bind(newId(12), eventId, p.name, p.group, newSecret(32), code, newSecret(32), now),
    );
  }
  // D1 limita el tamaño de cada batch; lo partimos en grupos.
  for (let i = 0; i < statements.length; i += 50) await env.DB.batch(statements.slice(i, i + 50));
}

// ---- Handlers ----

async function createEvent(request: Request, env: Env, user: SessionUser, now: Date) {
  const body = await readJson(request);
  const name = cleanText(body.name);
  if (!name) throw new HttpError(422, "Ponle un nombre al evento.");

  const productsIn = Array.isArray(body.products) ? body.products : [];
  const products = productsIn
    .map((p: { name?: unknown; emoji?: unknown; qty?: unknown }, i: number) => ({
      name: cleanText(p?.name, 40),
      emoji: cleanEmoji(p?.emoji),
      qty: Math.min(LIMITS.qtyPerPerson, Math.max(1, Math.floor(Number(p?.qty) || 1))),
      position: i,
    }))
    .filter((p: { name: string }) => p.name);
  if (products.length === 0) throw new HttpError(422, "Agrega al menos un producto, por ejemplo Helado.");
  if (products.length > LIMITS.products) throw new HttpError(422, `Máximo ${LIMITS.products} productos por evento.`);

  const participants = parseParticipants(body.participants);
  if (participants.length === 0) throw new HttpError(422, "Agrega al menos un participante.");
  if (participants.length > LIMITS.participants)
    throw new HttpError(422, `Máximo ${LIMITS.participants} participantes por evento.`);

  const id = newId(10);
  const adminKey = newSecret(32);
  const staffKey = newSecret(24);
  const iso = now.toISOString();

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO vale_events (id, name, org_name, event_date, admin_key_hash, staff_key_hash, status, created_at, public_code,
                               owner_user_id, per_device_limit, event_type)
       VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      name,
      cleanText(body.orgName) || null,
      cleanText(body.eventDate, 20) || null,
      await sha256Hex(adminKey),
      await sha256Hex(staffKey),
      iso,
      newId(12),
      user.id,
      cleanPerDevice(body.perDeviceLimit),
      cleanText(body.eventType, 40) || null,
    ),
    ...products.map((p: { name: string; emoji: string; qty: number; position: number }) =>
      env.DB.prepare(
        "INSERT INTO vale_products (id, event_id, name, emoji, qty_per_person, position) VALUES (?, ?, ?, ?, ?, ?)",
      ).bind(newId(10), id, p.name, p.emoji, p.qty, p.position),
    ),
  ]);
  await insertParticipants(env, id, participants, iso);

  return json({ event: { id, name }, adminKey, staffKey }, 201);
}

async function ensurePublicCode(env: Env, event: EventRow): Promise<string> {
  if (event.public_code) return event.public_code;
  const code = newId(12);
  await env.DB.prepare("UPDATE vale_events SET public_code = ? WHERE id = ? AND public_code IS NULL").bind(code, event.id).run();
  const row = await env.DB.prepare("SELECT public_code FROM vale_events WHERE id = ?").bind(event.id).first<{ public_code: string }>();
  event.public_code = row?.public_code ?? code;
  return event.public_code;
}

async function adminOverview(env: Env, event: EventRow) {
  const products = await loadProducts(env, event.id);
  const participants =
    (
      await env.DB.prepare("SELECT * FROM vale_participants WHERE event_id = ? ORDER BY name COLLATE NOCASE")
        .bind(event.id)
        .all<ParticipantRow>()
    ).results ?? [];
  const redemptions =
    (
      await env.DB.prepare(
        "SELECT * FROM vale_redemptions WHERE event_id = ? AND undone_at IS NULL ORDER BY created_at DESC",
      )
        .bind(event.id)
        .all<RedemptionRow>()
    ).results ?? [];

  const byParticipant = new Map<string, RedemptionRow[]>();
  for (const r of redemptions) {
    const list = byParticipant.get(r.participant_id) ?? [];
    list.unshift(r);
    byParticipant.set(r.participant_id, list);
  }
  const names = new Map(participants.map((p) => [p.id, p.name]));
  const productById = new Map(products.map((p) => [p.id, p]));

  const publicCode = await ensurePublicCode(env, event);
  return json({
    event: { ...publicEvent(event), publicCode },
    products: products.map((p) => ({ id: p.id, name: p.name, emoji: p.emoji, qty: p.qty_per_person })),
    stats: await eventStats(env, event.id, products),
    participants: participants.map((p) => ({
      id: p.id,
      name: p.name,
      group: p.group_name,
      status: p.status,
      token: p.token,
      printCode: p.print_code,
      deviceBound: Boolean(p.device_id),
      deviceBoundAt: p.device_bound_at,
      products: productStatus(products, byParticipant.get(p.id) ?? []),
    })),
    activity: redemptions.slice(0, 30).map((r) => ({
      id: r.id,
      participant: names.get(r.participant_id) ?? "—",
      product: productById.get(r.product_id)?.name ?? "—",
      emoji: productById.get(r.product_id)?.emoji ?? "🎁",
      method: r.method,
      station: r.station,
      at: r.created_at,
    })),
  });
}

async function staffOverview(env: Env, event: EventRow) {
  const products = await loadProducts(env, event.id);
  return json({
    event: publicEvent(event),
    products: products.map((p) => ({ id: p.id, name: p.name, emoji: p.emoji, qty: p.qty_per_person })),
    stats: await eventStats(env, event.id, products),
  });
}

async function searchParticipants(request: Request, env: Env, event: EventRow) {
  const q = cleanText(new URL(request.url).searchParams.get("q") ?? "", 40);
  if (q.length < 2) return json({ participants: [] });
  const rows =
    (
      await env.DB.prepare(
        `SELECT id, name, group_name, status FROM vale_participants
          WHERE event_id = ? AND name LIKE ? ESCAPE '\\' ORDER BY name COLLATE NOCASE LIMIT 8`,
      )
        .bind(event.id, `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`)
        .all<{ id: string; name: string; group_name: string | null; status: string }>()
    ).results ?? [];
  return json({ participants: rows.map((r) => ({ id: r.id, name: r.name, group: r.group_name, status: r.status })) });
}

type RedeemResult =
  | "ok"
  | "already"
  | "expired"
  | "invalid"
  | "revoked"
  | "wrong_event"
  | "closed"
  | "unknown_product";

async function redeem(request: Request, env: Env, event: EventRow, role: Role, now: Date) {
  const body = await readJson(request);
  const station = cleanText(body.station, 30) || null;
  const products = await loadProducts(env, event.id);
  const product = products.find((p) => p.id === body.productId);
  const reply = (result: RedeemResult, extra: Record<string, unknown> = {}) => json({ result, ...extra });

  if (!product) return reply("unknown_product");
  if (event.status !== "active") return reply("closed");

  let participant: ParticipantRow | null = null;
  let method: "qr" | "print" | "manual";

  if (typeof body.participantId === "string" && body.manual === true) {
    // Entrega manual desde la búsqueda por nombre (el mesón verificó al niño en persona).
    method = "manual";
    participant = await env.DB.prepare("SELECT * FROM vale_participants WHERE id = ? AND event_id = ?")
      .bind(body.participantId, event.id)
      .first<ParticipantRow>();
    if (!participant) return reply("invalid");
  } else {
    const parsed = parseCode(typeof body.code === "string" ? body.code : "");
    if (parsed.kind === "invalid") return reply("invalid");
    if (parsed.kind === "digital") {
      method = "qr";
      participant = await env.DB.prepare("SELECT * FROM vale_participants WHERE id = ?")
        .bind(parsed.participantId)
        .first<ParticipantRow>();
      if (!participant) return reply("invalid");
      if (participant.event_id !== event.id) return reply("wrong_event");
      const expected = await digitalSignature(participant.qr_key, participant.id, parsed.window);
      if (!safeEqual(expected, parsed.signature)) return reply("invalid");
      if (Math.abs(qrWindow(now.getTime()) - parsed.window) > QR_WINDOW_TOLERANCE) {
        return reply("expired", { participant: { name: participant.name, group: participant.group_name } });
      }
    } else {
      method = "print";
      if (parsed.eventId && parsed.eventId !== event.id) return reply("wrong_event");
      participant = await env.DB.prepare("SELECT * FROM vale_participants WHERE event_id = ? AND print_code = ?")
        .bind(event.id, parsed.printCode)
        .first<ParticipantRow>();
      if (!participant) return reply("invalid");
    }
  }

  const who = { id: participant.id, name: participant.name, group: participant.group_name };
  const productInfo = { id: product.id, name: product.name, emoji: product.emoji };
  if (participant.status !== "active") return reply("revoked", { participant: who, product: productInfo });

  // Inserción atómica: solo entra si aún queda cupo para ese producto. D1 ejecuta cada
  // sentencia de forma serializada, así dos mesones no pueden canjear el mismo vale a la vez.
  const redemptionId = newId(14);
  const iso = now.toISOString();
  const inserted = await env.DB.prepare(
    `INSERT INTO vale_redemptions (id, event_id, participant_id, product_id, method, station, created_at)
     SELECT ?, ?, ?, ?, ?, ?, ?
      WHERE (SELECT COUNT(*) FROM vale_redemptions
              WHERE participant_id = ? AND product_id = ? AND undone_at IS NULL) < ?`,
  )
    .bind(redemptionId, event.id, participant.id, product.id, method, station, iso, participant.id, product.id, product.qty_per_person)
    .run();

  const used = (await activeRedemptionsFor(env, participant.id)).filter((r) => r.product_id === product.id);
  const remaining = Math.max(0, product.qty_per_person - used.length);

  if (!inserted.meta?.changes) {
    const last = used[used.length - 1];
    return reply("already", {
      participant: who,
      product: productInfo,
      lastAt: last?.created_at ?? null,
      lastStation: last?.station ?? null,
      qty: product.qty_per_person,
    });
  }
  return reply("ok", {
    participant: who,
    product: productInfo,
    method,
    redemptionId,
    remaining,
    qty: product.qty_per_person,
    undoUntil: new Date(now.getTime() + (role === "admin" ? 24 * 3600_000 : LIMITS.undoStaffMs)).toISOString(),
  });
}

async function undoRedemption(env: Env, event: EventRow, role: Role, redemptionId: string, now: Date) {
  const r = await env.DB.prepare("SELECT * FROM vale_redemptions WHERE id = ? AND event_id = ?")
    .bind(redemptionId, event.id)
    .first<RedemptionRow>();
  if (!r) throw new HttpError(404, "Canje no encontrado.");
  if (r.undone_at) return json({ ok: true });
  if (role === "staff" && now.getTime() - Date.parse(r.created_at) > LIMITS.undoStaffMs) {
    throw new HttpError(403, "Ya pasaron 2 minutos. Solo el organizador puede deshacer este canje.");
  }
  await env.DB.prepare("UPDATE vale_redemptions SET undone_at = ? WHERE id = ?").bind(now.toISOString(), r.id).run();
  return json({ ok: true });
}

async function participantAction(env: Env, event: EventRow, participantId: string, action: string) {
  const p = await env.DB.prepare("SELECT * FROM vale_participants WHERE id = ? AND event_id = ?")
    .bind(participantId, event.id)
    .first<ParticipantRow>();
  if (!p) throw new HttpError(404, "Participante no encontrado.");

  if (action === "unbind") {
    await env.DB.prepare("UPDATE vale_participants SET device_id = NULL, device_bound_at = NULL WHERE id = ?")
      .bind(p.id)
      .run();
  } else if (action === "reissue") {
    // Invalida el link, el QR y el código impreso anteriores. Los canjes hechos se mantienen.
    const codes = new Set(
      (
        (
          await env.DB.prepare("SELECT print_code FROM vale_participants WHERE event_id = ?")
            .bind(event.id)
            .all<{ print_code: string }>()
        ).results ?? []
      ).map((r) => r.print_code),
    );
    let code = newPrintCode();
    while (codes.has(code)) code = newPrintCode();
    await env.DB.prepare(
      `UPDATE vale_participants SET token = ?, print_code = ?, qr_key = ?, device_id = NULL, device_bound_at = NULL
        WHERE id = ?`,
    )
      .bind(newSecret(32), code, newSecret(32), p.id)
      .run();
  } else if (action === "revoke" || action === "restore") {
    await env.DB.prepare("UPDATE vale_participants SET status = ? WHERE id = ?")
      .bind(action === "revoke" ? "revoked" : "active", p.id)
      .run();
  } else {
    throw new HttpError(404, "Acción desconocida.");
  }
  return json({ ok: true });
}

async function addParticipants(request: Request, env: Env, event: EventRow, now: Date) {
  const body = await readJson(request);
  const list = parseParticipants(body.participants);
  if (list.length === 0) throw new HttpError(422, "No hay nombres para agregar.");
  const current = await env.DB.prepare("SELECT COUNT(*) AS n FROM vale_participants WHERE event_id = ?")
    .bind(event.id)
    .first<{ n: number }>();
  if (Number(current?.n ?? 0) + list.length > LIMITS.participants) {
    throw new HttpError(422, `Máximo ${LIMITS.participants} participantes por evento.`);
  }
  await insertParticipants(env, event.id, list, now.toISOString());
  return json({ ok: true, added: list.length }, 201);
}

async function setStatus(request: Request, env: Env, event: EventRow) {
  const body = await readJson(request);
  const status = body.status === "closed" ? "closed" : "active";
  await env.DB.prepare("UPDATE vale_events SET status = ? WHERE id = ?").bind(status, event.id).run();
  return json({ ok: true, status });
}

async function rotateStaffKey(env: Env, event: EventRow) {
  const staffKey = newSecret(24);
  await env.DB.prepare("UPDATE vale_events SET staff_key_hash = ? WHERE id = ?")
    .bind(await sha256Hex(staffKey), event.id)
    .run();
  return json({ staffKey });
}

/** Vista del vale para la familia. El primer teléfono que lo abre queda como dueño. */
async function publicVale(request: Request, env: Env, token: string, now: Date) {
  if (!/^[0-9A-Za-z]{20,64}$/.test(token)) throw new HttpError(404, "Vale no encontrado.");
  const p = await env.DB.prepare("SELECT * FROM vale_participants WHERE token = ?").bind(token).first<ParticipantRow>();
  if (!p) throw new HttpError(404, "Vale no encontrado.");
  const event = await loadEvent(env, p.event_id);
  const products = await loadProducts(env, event.id);

  const device = (request.headers.get("X-Device") ?? "").trim();
  if (!/^[0-9A-Za-z]{16,64}$/.test(device)) throw new HttpError(400, "Falta el identificador del dispositivo.");

  let owner = p.device_id;
  if (!owner) {
    // Amarre atómico: solo gana el primer dispositivo aunque se abra en dos a la vez.
    await env.DB.prepare(
      "UPDATE vale_participants SET device_id = ?, device_bound_at = ? WHERE id = ? AND device_id IS NULL",
    )
      .bind(device, now.toISOString(), p.id)
      .run();
    owner =
      (
        await env.DB.prepare("SELECT device_id FROM vale_participants WHERE id = ?")
          .bind(p.id)
          .first<{ device_id: string | null }>()
      )?.device_id ?? null;
  }

  const base = {
    event: { name: event.name, orgName: event.org_name, eventDate: event.event_date, status: event.status },
    participant: { name: p.name, group: p.group_name },
    serverTime: now.toISOString(),
  };
  if (owner !== device) {
    return json({ ...base, locked: true }, 423);
  }
  return json({
    ...base,
    locked: false,
    status: p.status,
    participantId: p.id,
    qrKey: p.qr_key,
    products: productStatus(products, await activeRedemptionsFor(env, p.id)),
  });
}

// ---- Router ----
// ---- QR único del evento (autoservicio de las familias) ----

const cleanDevice = (request: Request): string | null => {
  const d = request.headers.get("X-Device") ?? "";
  return /^[0-9A-Za-z]{16,64}$/.test(d) ? d : null;
};

async function loadEventByCode(env: Env, code: string): Promise<EventRow> {
  const event = await env.DB.prepare("SELECT * FROM vale_events WHERE public_code = ?").bind(code).first<EventRow>();
  if (!event) throw new HttpError(404, "Este QR no corresponde a ningún evento.");
  return event;
}

/** Niños que este teléfono ya canjeó en el evento. */
async function deviceClaims(env: Env, eventId: string, device: string | null) {
  if (!device) return [] as { participant_id: string; product_id: string; created_at: string }[];
  const r = await env.DB.prepare(
    `SELECT participant_id, product_id, created_at FROM vale_redemptions
      WHERE event_id = ? AND device_id = ? AND undone_at IS NULL ORDER BY created_at`,
  )
    .bind(eventId, device)
    .all<{ participant_id: string; product_id: string; created_at: string }>();
  return r.results ?? [];
}

async function selfServiceInfo(request: Request, env: Env, code: string, now: Date) {
  const event = await loadEventByCode(env, code);
  const products = await loadProducts(env, event.id);
  const participants =
    (
      await env.DB.prepare(
        "SELECT id, name, group_name FROM vale_participants WHERE event_id = ? AND status = 'active' ORDER BY name COLLATE NOCASE",
      )
        .bind(event.id)
        .all<{ id: string; name: string; group_name: string | null }>()
    ).results ?? [];
  const counts =
    (
      await env.DB.prepare(
        `SELECT participant_id, product_id, COUNT(*) AS n, MAX(created_at) AS last_at FROM vale_redemptions
          WHERE event_id = ? AND undone_at IS NULL GROUP BY participant_id, product_id`,
      )
        .bind(event.id)
        .all<{ participant_id: string; product_id: string; n: number; last_at: string }>()
    ).results ?? [];
  const used = new Map(counts.map((c) => [`${c.participant_id}:${c.product_id}`, { n: Number(c.n), lastAt: c.last_at }]));
  const mine = await deviceClaims(env, event.id, cleanDevice(request));
  return json({
    event: { id: event.id, name: event.name, orgName: event.org_name, eventDate: event.event_date, status: event.status },
    products: products.map((p) => ({ id: p.id, name: p.name, emoji: p.emoji, qty: p.qty_per_person })),
    participants: participants.map((p) => ({
      id: p.id,
      name: p.name,
      group: p.group_name,
      used: Object.fromEntries(products.map((pr) => [pr.id, used.get(`${p.id}:${pr.id}`)?.n ?? 0])),
    })),
    mine: mine.map((m) => ({ participantId: m.participant_id, productId: m.product_id, at: m.created_at })),
    perDevice: perDeviceOf(event),
    stats: await eventStats(env, event.id, products),
    serverTime: now.toISOString(),
  });
}

async function selfServiceClaim(request: Request, env: Env, code: string, now: Date) {
  const event = await loadEventByCode(env, code);
  const device = cleanDevice(request);
  if (!device) throw new HttpError(400, "No pude identificar este teléfono. Recarga la página.");
  const body = await readJson(request);
  const products = await loadProducts(env, event.id);
  const product = products.find((p) => p.id === body.productId);
  const reply = (result: string, extra: Record<string, unknown> = {}) =>
    json({ result, serverTime: now.toISOString(), ...extra });
  if (!product) return reply("unknown_product");
  if (event.status !== "active") return reply("closed");

  const participant = await env.DB.prepare("SELECT * FROM vale_participants WHERE id = ? AND event_id = ?")
    .bind(body.participantId, event.id)
    .first<ParticipantRow>();
  if (!participant) return reply("invalid");
  const who = { id: participant.id, name: participant.name, group: participant.group_name };
  const productInfo = { id: product.id, name: product.name, emoji: product.emoji };
  if (participant.status !== "active") return reply("revoked", { participant: who, product: productInfo });

  // Un teléfono puede canjear por sus hijos (hasta un tope), para que nadie retire lo de todo el curso.
  const mine = await deviceClaims(env, event.id, device);
  const kids = new Set(mine.map((m) => m.participant_id));
  const perDevice = perDeviceOf(event);
  if (!kids.has(participant.id) && kids.size >= perDevice) {
    return reply("device_limit", { participant: who, product: productInfo, limit: perDevice });
  }

  const redemptionId = newId(14);
  const iso = now.toISOString();
  const inserted = await env.DB.prepare(
    `INSERT INTO vale_redemptions (id, event_id, participant_id, product_id, method, station, created_at, device_id)
     SELECT ?, ?, ?, ?, 'self', NULL, ?, ?
      WHERE (SELECT COUNT(*) FROM vale_redemptions
              WHERE participant_id = ? AND product_id = ? AND undone_at IS NULL) < ?`,
  )
    .bind(redemptionId, event.id, participant.id, product.id, iso, device, participant.id, product.id, product.qty_per_person)
    .run();
  const usedRows = (await activeRedemptionsFor(env, participant.id)).filter((r) => r.product_id === product.id);
  const remaining = Math.max(0, product.qty_per_person - usedRows.length);
  if (!inserted.meta?.changes) {
    const last = usedRows[usedRows.length - 1];
    return reply("already", { participant: who, product: productInfo, lastAt: last?.created_at ?? null, qty: product.qty_per_person });
  }
  return reply("ok", { participant: who, product: productInfo, redemptionId, at: iso, remaining, qty: product.qty_per_person });
}

export async function handle(request: Request, env: Env, path: string[], now: Date = new Date()): Promise<Response> {
  try {
    const method = request.method.toUpperCase();
    const [a, b, c, d, e] = path;

    const auth = await authRoutes(request, env, path, now);
    if (auth) return auth;
    if (a === "events" && !b && method === "POST") {
      const user = await sessionUser(request, env, now);
      if (!user) throw new HttpError(401, "Ingresa con tu usuario para crear eventos.");
      return await createEvent(request, env, user, now);
    }
    if (a === "v" && b && !c && method === "GET") return await publicVale(request, env, b, now);
    if (a === "c" && b && !c && method === "GET") return await selfServiceInfo(request, env, b, now);
    if (a === "c" && b && c === "claim" && method === "POST") return await selfServiceClaim(request, env, b, now);

    if (a === "events" && b) {
      const event = await loadEvent(env, b);
      if (!c && method === "GET") {
        const role = await authorize(request, env, event, "staff", now);
        return role === "admin" ? await adminOverview(env, event) : await staffOverview(env, event);
      }
      if (c === "redeem" && method === "POST") {
        const role = await authorize(request, env, event, "staff", now);
        return await redeem(request, env, event, role, now);
      }
      if (c === "participants" && !d && method === "GET") {
        await authorize(request, env, event, "staff", now);
        return await searchParticipants(request, env, event);
      }
      if (c === "redemptions" && d && e === "undo" && method === "POST") {
        const role = await authorize(request, env, event, "staff", now);
        return await undoRedemption(env, event, role, d, now);
      }
      // Desde aquí, solo el organizador.
      if (c === "participants" && !d && method === "POST") {
        await authorize(request, env, event, "admin", now);
        return await addParticipants(request, env, event, now);
      }
      if (c === "participants" && d && e && method === "POST") {
        await authorize(request, env, event, "admin", now);
        return await participantAction(env, event, d, e);
      }
      if (c === "status" && method === "POST") {
        await authorize(request, env, event, "admin", now);
        return await setStatus(request, env, event);
      }
      if (c === "settings" && method === "POST") {
        await authorize(request, env, event, "admin", now);
        const body = await readJson(request);
        const perDeviceLimit = cleanPerDevice(body.perDeviceLimit);
        await env.DB.prepare("UPDATE vale_events SET per_device_limit = ? WHERE id = ?").bind(perDeviceLimit, event.id).run();
        return json({ ok: true, perDeviceLimit });
      }
      if (c === "staff-key" && method === "POST") {
        await authorize(request, env, event, "admin", now);
        return await rotateStaffKey(env, event);
      }
    }
    return json({ error: "Ruta no encontrada." }, 404);
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    console.error("vales api error", err);
    return json({ error: "Error interno. Intenta de nuevo." }, 500);
  }
}
