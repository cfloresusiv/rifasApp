// Ingreso con usuario y contraseña para el módulo de vales.
// - Contraseñas con PBKDF2 y sal propia; nunca se guardan ni se devuelven en claro.
// - Sesión en cookie HttpOnly, Secure, SameSite=Strict, solo para /api/vales; en la base va el hash.
// - Cuentas nuevas solo por invitación de un solo uso (el primer administrador incluido).
// - Tras 8 intentos fallidos, ese usuario queda bloqueado 15 minutos.

import { hashPassword, newId, newSecret, safeEqual, sha256Hex } from "./crypto.ts";
import { HttpError, cleanEmoji, cleanText, json, readJson, type Env } from "./http.ts";

export type SessionUser = { id: string; username: string; name: string | null; role: "owner" | "organizer" };

interface UserRow {
  id: string;
  username: string;
  name: string | null;
  role: string;
  pass_hash: string;
  pass_salt: string;
  status: string;
  created_at: string;
  last_login_at: string | null;
}

const COOKIE = "vales_session";
const SESSION_DAYS = 30;
const INVITE_DAYS = 7;
const MAX_FAILURES = 8;
const LOCK_MS = 15 * 60_000;
const MIN_PASSWORD = 8;

const cleanUsername = (v: unknown) =>
  typeof v === "string" ? v.trim().toLowerCase().replace(/\s+/g, "").slice(0, 40) : "";
const validUsername = (u: string) => /^[a-z0-9._@-]{3,40}$/.test(u);

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("Cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=") || null;
  }
  return null;
}

function sessionCookie(token: string, maxAge: number) {
  return `${COOKIE}=${token}; Path=/api/vales; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

function withCookie(res: Response, cookie: string) {
  res.headers.append("Set-Cookie", cookie);
  return res;
}

/** Rechaza pedidos con cuerpo que vienen de otro sitio (además de SameSite=Strict). */
export function checkOrigin(request: Request) {
  const origin = request.headers.get("Origin");
  if (!origin || request.method === "GET") return;
  try {
    if (new URL(origin).host !== new URL(request.url).host) throw new HttpError(403, "Origen no permitido.");
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(403, "Origen no permitido.");
  }
}

export async function sessionUser(request: Request, env: Env, now: Date = new Date()): Promise<SessionUser | null> {
  const token = readCookie(request, COOKIE);
  if (!token || !/^[0-9A-Za-z]{32,64}$/.test(token)) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.username, u.name, u.role, u.status, s.expires_at
       FROM vale_sessions s JOIN vale_users u ON u.id = s.user_id
      WHERE s.id_hash = ?`,
  )
    .bind(await sha256Hex(token))
    .first<{ id: string; username: string; name: string | null; role: string; status: string; expires_at: string }>();
  if (!row || row.status !== "active" || Date.parse(row.expires_at) <= now.getTime()) return null;
  return { id: row.id, username: row.username, name: row.name, role: row.role === "owner" ? "owner" : "organizer" };
}

async function requireUser(request: Request, env: Env, now: Date) {
  const user = await sessionUser(request, env, now);
  if (!user) throw new HttpError(401, "Ingresa con tu usuario para continuar.");
  return user;
}

async function requireOwner(request: Request, env: Env, now: Date) {
  const user = await requireUser(request, env, now);
  if (user.role !== "owner") throw new HttpError(403, "Solo el administrador puede hacer esto.");
  return user;
}

async function startSession(env: Env, userId: string, now: Date) {
  const token = newSecret(48);
  const expires = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  await env.DB.prepare("INSERT INTO vale_sessions (id_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256Hex(token), userId, now.toISOString(), expires.toISOString())
    .run();
  // Limpieza perezosa de sesiones vencidas.
  await env.DB.prepare("DELETE FROM vale_sessions WHERE expires_at < ?").bind(now.toISOString()).run();
  return sessionCookie(token, SESSION_DAYS * 86_400);
}

const publicUser = (u: Pick<UserRow, "id" | "username" | "name" | "role">) => ({
  id: u.id,
  username: u.username,
  name: u.name,
  role: u.role === "owner" ? "owner" : "organizer",
});

// ---- Ingreso ----

async function login(request: Request, env: Env, now: Date) {
  const body = await readJson(request);
  const username = cleanUsername(body.username);
  const password = typeof body.password === "string" ? body.password : "";
  const fail = () => new HttpError(401, "Usuario o contraseña incorrectos.");
  if (!username || !password) throw fail();

  const attempt = await env.DB.prepare("SELECT failures, window_start FROM vale_login_attempts WHERE username = ?")
    .bind(username)
    .first<{ failures: number; window_start: string }>();
  const windowOpen = attempt && now.getTime() - Date.parse(attempt.window_start) < LOCK_MS;
  if (windowOpen && attempt.failures >= MAX_FAILURES)
    throw new HttpError(429, "Demasiados intentos. Espera 15 minutos e intenta de nuevo.");

  const user = await env.DB.prepare("SELECT * FROM vale_users WHERE username = ?").bind(username).first<UserRow>();
  // Siempre calculamos el hash para no delatar si el usuario existe por el tiempo de respuesta.
  const { hash } = await hashPassword(password, user?.pass_salt ?? "00000000000000000000000000000000");
  if (!user || user.status !== "active" || !safeEqual(hash, user.pass_hash)) {
    const failures = windowOpen ? attempt.failures + 1 : 1;
    const start = windowOpen ? attempt.window_start : now.toISOString();
    await env.DB.prepare(
      `INSERT INTO vale_login_attempts (username, failures, window_start) VALUES (?, ?, ?)
       ON CONFLICT(username) DO UPDATE SET failures = excluded.failures, window_start = excluded.window_start`,
    )
      .bind(username, failures, start)
      .run();
    throw fail();
  }
  await env.DB.prepare("DELETE FROM vale_login_attempts WHERE username = ?").bind(username).run();
  await env.DB.prepare("UPDATE vale_users SET last_login_at = ? WHERE id = ?").bind(now.toISOString(), user.id).run();
  return withCookie(json({ user: publicUser(user) }), await startSession(env, user.id, now));
}

async function logout(request: Request, env: Env) {
  const token = readCookie(request, COOKIE);
  if (token) await env.DB.prepare("DELETE FROM vale_sessions WHERE id_hash = ?").bind(await sha256Hex(token)).run();
  return withCookie(json({ ok: true }), sessionCookie("", 0));
}

// ---- Invitaciones ----

async function loadInvite(env: Env, code: string, now: Date) {
  if (!/^[0-9A-Za-z]{20,64}$/.test(code)) return null;
  const row = await env.DB.prepare("SELECT * FROM vale_invites WHERE code_hash = ?")
    .bind(await sha256Hex(code))
    .first<{ code_hash: string; role: string; expires_at: string; used_at: string | null }>();
  if (!row || row.used_at || Date.parse(row.expires_at) <= now.getTime()) return null;
  return row;
}

/** Crea una invitación y devuelve el código en claro (solo esta vez). También la usa el script del primer administrador. */
export async function createInvite(env: Env, role: "owner" | "organizer", createdBy: string | null, now: Date) {
  const code = newSecret(32);
  const expires = new Date(now.getTime() + INVITE_DAYS * 86_400_000);
  await env.DB.prepare(
    "INSERT INTO vale_invites (code_hash, role, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
  )
    .bind(await sha256Hex(code), role, createdBy, now.toISOString(), expires.toISOString())
    .run();
  return { code, expiresAt: expires.toISOString() };
}

async function inviteInfo(env: Env, code: string, now: Date) {
  const invite = await loadInvite(env, code, now);
  return json({ valid: !!invite, role: invite?.role ?? null });
}

async function activate(request: Request, env: Env, now: Date) {
  const body = await readJson(request);
  const code = typeof body.code === "string" ? body.code : "";
  const invite = await loadInvite(env, code, now);
  if (!invite) throw new HttpError(410, "Esta invitación ya se usó o venció. Pide una nueva.");
  const username = cleanUsername(body.username);
  if (!validUsername(username))
    throw new HttpError(422, "El usuario debe tener entre 3 y 40 letras, números, punto, guion o @.");
  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < MIN_PASSWORD) throw new HttpError(422, `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
  if (password.length > 200) throw new HttpError(422, "La contraseña es demasiado larga.");
  const taken = await env.DB.prepare("SELECT 1 FROM vale_users WHERE username = ?").bind(username).first();
  if (taken) throw new HttpError(409, "Ese usuario ya existe. Elige otro.");

  const id = newId(12);
  const { hash, salt } = await hashPassword(password);
  // Marcamos la invitación como usada en la misma operación para que no se pueda usar dos veces.
  const used = await env.DB.prepare(
    "UPDATE vale_invites SET used_at = ?, used_by = ? WHERE code_hash = ? AND used_at IS NULL",
  )
    .bind(now.toISOString(), id, invite.code_hash)
    .run();
  if (!used.meta?.changes) throw new HttpError(410, "Esta invitación ya se usó o venció. Pide una nueva.");
  await env.DB.prepare(
    `INSERT INTO vale_users (id, username, name, role, pass_hash, pass_salt, status, created_at, last_login_at)
     VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
  )
    .bind(id, username, cleanText(body.name) || null, invite.role === "owner" ? "owner" : "organizer", hash, salt, now.toISOString(), now.toISOString())
    .run();
  const user = { id, username, name: cleanText(body.name) || null, role: invite.role };
  return withCookie(json({ user: publicUser(user) }, 201), await startSession(env, id, now));
}

async function changePassword(request: Request, env: Env, now: Date) {
  const user = await requireUser(request, env, now);
  const body = await readJson(request);
  const row = await env.DB.prepare("SELECT * FROM vale_users WHERE id = ?").bind(user.id).first<UserRow>();
  const current = typeof body.current === "string" ? body.current : "";
  const next = typeof body.next === "string" ? body.next : "";
  if (!row || !safeEqual((await hashPassword(current, row.pass_salt)).hash, row.pass_hash))
    throw new HttpError(401, "La contraseña actual no es correcta.");
  if (next.length < MIN_PASSWORD || next.length > 200)
    throw new HttpError(422, `La nueva contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
  const { hash, salt } = await hashPassword(next);
  await env.DB.batch([
    env.DB.prepare("UPDATE vale_users SET pass_hash = ?, pass_salt = ? WHERE id = ?").bind(hash, salt, user.id),
    env.DB.prepare("DELETE FROM vale_sessions WHERE user_id = ?").bind(user.id),
  ]);
  return withCookie(json({ ok: true }), await startSession(env, user.id, now));
}

// ---- Administración de usuarios ----

async function listUsers(env: Env) {
  const r = await env.DB.prepare(
    "SELECT id, username, name, role, status, created_at, last_login_at FROM vale_users ORDER BY created_at",
  ).all<UserRow>();
  return json({
    users: (r.results ?? []).map((u) => ({
      ...publicUser(u),
      status: u.status,
      createdAt: u.created_at,
      lastLoginAt: u.last_login_at,
    })),
  });
}

async function setUserStatus(request: Request, env: Env, owner: SessionUser, userId: string) {
  const body = await readJson(request);
  const status = body.status === "disabled" ? "disabled" : "active";
  if (userId === owner.id) throw new HttpError(422, "No puedes desactivar tu propia cuenta.");
  const r = await env.DB.prepare("UPDATE vale_users SET status = ? WHERE id = ?").bind(status, userId).run();
  if (!r.meta?.changes) throw new HttpError(404, "Usuario no encontrado.");
  if (status === "disabled") await env.DB.prepare("DELETE FROM vale_sessions WHERE user_id = ?").bind(userId).run();
  return json({ ok: true });
}

// ---- Catálogo (alimentos y tipos de evento) ----

async function listCatalog(env: Env) {
  const r = await env.DB.prepare("SELECT id, kind, name, emoji FROM vale_catalog ORDER BY kind, position, created_at").all<{
    id: string;
    kind: string;
    name: string;
    emoji: string;
  }>();
  const rows = r.results ?? [];
  const pick = (kind: string) => rows.filter((x) => x.kind === kind).map(({ id, name, emoji }) => ({ id, name, emoji }));
  return json({ products: pick("product"), types: pick("type") });
}

async function addCatalog(request: Request, env: Env, now: Date) {
  const body = await readJson(request);
  const kind = body.kind === "type" ? "type" : "product";
  const name = cleanText(body.name, 40);
  if (!name) throw new HttpError(422, "Escribe un nombre.");
  const count = await env.DB.prepare("SELECT COUNT(*) AS n, MAX(position) AS p FROM vale_catalog WHERE kind = ?")
    .bind(kind)
    .first<{ n: number; p: number | null }>();
  if (Number(count?.n ?? 0) >= 40) throw new HttpError(422, "El catálogo ya tiene 40 elementos de este tipo.");
  const id = newId(10);
  await env.DB.prepare("INSERT INTO vale_catalog (id, kind, name, emoji, position, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, kind, name, cleanEmoji(body.emoji), Number(count?.p ?? -1) + 1, now.toISOString())
    .run();
  return json({ item: { id, kind, name, emoji: cleanEmoji(body.emoji) } }, 201);
}

async function removeCatalog(env: Env, id: string) {
  await env.DB.prepare("DELETE FROM vale_catalog WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

// ---- Eventos del usuario ----

async function myEvents(env: Env, user: SessionUser) {
  const sql = `SELECT e.id, e.name, e.event_type, e.event_date, e.status, e.created_at, u.username AS owner,
                      (SELECT COALESCE(SUM(p.units), 0) FROM vale_participants p WHERE p.event_id = e.id AND p.status = 'active') AS kids,
                      (SELECT COUNT(*) FROM vale_redemptions r WHERE r.event_id = e.id AND r.undone_at IS NULL) AS delivered
                 FROM vale_events e LEFT JOIN vale_users u ON u.id = e.owner_user_id
                ${user.role === "owner" ? "" : "WHERE e.owner_user_id = ?"}
                ORDER BY e.created_at DESC LIMIT 100`;
  const stmt = env.DB.prepare(sql);
  const r = await (user.role === "owner" ? stmt : stmt.bind(user.id)).all<{
    id: string;
    name: string;
    event_type: string | null;
    event_date: string | null;
    status: string;
    created_at: string;
    owner: string | null;
    kids: number;
    delivered: number;
  }>();
  return json({
    events: (r.results ?? []).map((e) => ({
      id: e.id,
      name: e.name,
      type: e.event_type,
      eventDate: e.event_date,
      status: e.status,
      createdAt: e.created_at,
      owner: e.owner,
      kids: Number(e.kids),
      delivered: Number(e.delivered),
    })),
  });
}

/** Rutas bajo /api/vales/auth/* y /api/vales/admin/*. Devuelve null si la ruta no es de aquí. */
export async function authRoutes(request: Request, env: Env, path: string[], now: Date): Promise<Response | null> {
  const method = request.method.toUpperCase();
  const [a, b, c, d] = path;
  if (a !== "auth" && a !== "admin") return null;
  checkOrigin(request);

  if (a === "auth") {
    if (b === "me" && method === "GET") return json({ user: await sessionUser(request, env, now) });
    if (b === "login" && method === "POST") return await login(request, env, now);
    if (b === "logout" && method === "POST") return await logout(request, env);
    if (b === "invite" && c && method === "GET") return await inviteInfo(env, c, now);
    if (b === "activate" && method === "POST") return await activate(request, env, now);
    if (b === "password" && method === "POST") return await changePassword(request, env, now);
    return null;
  }

  // admin/*
  if (b === "events" && !c && method === "GET") return await myEvents(env, await requireUser(request, env, now));
  if (b === "catalog" && !c && method === "GET") {
    await requireUser(request, env, now);
    return await listCatalog(env);
  }
  if (b === "catalog" && !c && method === "POST") {
    await requireOwner(request, env, now);
    return await addCatalog(request, env, now);
  }
  if (b === "catalog" && c && d === "delete" && method === "POST") {
    await requireOwner(request, env, now);
    return await removeCatalog(env, c);
  }
  if (b === "users" && !c && method === "GET") {
    await requireOwner(request, env, now);
    return await listUsers(env);
  }
  if (b === "users" && c && d === "status" && method === "POST") {
    return await setUserStatus(request, env, await requireOwner(request, env, now), c);
  }
  if (b === "invites" && method === "POST") {
    const owner = await requireOwner(request, env, now);
    const body = await readJson(request);
    const role = body.role === "owner" ? "owner" : "organizer";
    return json(await createInvite(env, role, owner.id, now), 201);
  }
  return null;
}
