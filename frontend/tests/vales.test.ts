/* eslint-disable @typescript-eslint/no-explicit-any -- respuestas JSON en pruebas */
import { test } from "node:test";
import assert from "node:assert/strict";
import { handle, type Env } from "../server/vales/api.ts";
import { digitalPayload, printPayload, formatPrintCode, QR_WINDOW_MS } from "../server/vales/crypto.ts";
import { createTestDb } from "./d1-shim.ts";
import { createInvite } from "../server/vales/auth.ts";

const T0 = new Date("2026-12-20T18:00:00Z");
const at = (ms: number) => new Date(T0.getTime() + ms);

function req(method: string, path: string, opts: { body?: unknown; headers?: Record<string, string> } = {}) {
  return new Request(`https://rifas.test/api/vales/${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(opts.headers ?? {}) },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
}

async function call(env: Env, method: string, path: string, opts: { body?: unknown; headers?: Record<string, string> } = {}, now = T0) {
  const res = await handle(req(method, path, opts), env, path.split("?")[0].split("/").filter(Boolean), now);
  return { status: res.status, data: (await res.json()) as any };
}

/** Crea un usuario con una invitación y devuelve la cookie de sesión. */
export async function loginAs(env: Env, role: "owner" | "organizer" = "organizer", username = "cristian") {
  const { code } = await createInvite(env, role, null, T0);
  const res = await handle(
    req("POST", "auth/activate", { body: { code, username, name: username, password: "clave-segura-1" } }),
    env,
    ["auth", "activate"],
    T0,
  );
  assert.equal(res.status, 201);
  const cookie = (res.headers.get("Set-Cookie") ?? "").split(";")[0];
  return { Cookie: cookie };
}

async function setup(extra: Record<string, unknown> = {}) {
  const env: Env = { DB: createTestDb() };
  const session = await loginAs(env);
  const created = await call(env, "POST", "events", {
    headers: session,
    body: {
      ...extra,
      name: "Fiesta de Navidad 2°B",
      orgName: "Directiva 2°B",
      eventDate: "2026-12-20",
      products: [
        { name: "Helado", emoji: "🍦", qty: 1 },
        { name: "Dulce", emoji: "🍭", qty: 2 },
      ],
      participants: ["Sofía Pérez", { name: "Tomás Rojas", group: "2°B" }, "  ", "León Flores"],
    },
  });
  assert.equal(created.status, 201);
  const { adminKey, staffKey, event } = created.data;
  const admin = { "X-Admin-Key": adminKey };
  const staff = { "X-Staff-Key": staffKey };
  const overview = await call(env, "GET", `events/${event.id}`, { headers: admin });
  return { env, id: event.id as string, admin, staff, session, overview: overview.data };
}

test("crea evento, descarta nombres vacíos y calcula totales", async () => {
  const { overview } = await setup();
  assert.equal(overview.participants.length, 3);
  assert.equal(overview.stats.participants, 3);
  const helado = overview.stats.products.find((p: any) => p.name === "Helado");
  const dulce = overview.stats.products.find((p: any) => p.name === "Dulce");
  assert.deepEqual([helado.total, helado.delivered], [3, 0]);
  assert.equal(dulce.total, 6);
  assert.equal(overview.participants.find((p: any) => p.name === "Tomás Rojas").group, "2°B");
});

test("valida datos al crear", async () => {
  const env: Env = { DB: createTestDb() };
  const headers = await loginAs(env);
  assert.equal((await call(env, "POST", "events", { headers, body: { name: "", products: [], participants: [] } })).status, 422);
  assert.equal((await call(env, "POST", "events", { headers, body: { name: "X", products: [{ name: "Helado" }], participants: [] } })).status, 422);
  assert.equal((await call(env, "POST", "events", { body: { name: "X", products: [{ name: "Helado" }], participants: ["A"] } })).status, 401, "sin sesión no se crean eventos");
});

test("llaves: sin llave 401, el mesón no ve el panel del organizador", async () => {
  const { env, id, staff } = await setup();
  assert.equal((await call(env, "GET", `events/${id}`)).status, 401);
  assert.equal((await call(env, "GET", `events/${id}`, { headers: { "X-Staff-Key": "mala" } })).status, 401);
  const s = await call(env, "GET", `events/${id}`, { headers: staff });
  assert.equal(s.status, 200);
  assert.equal(s.data.participants, undefined, "el mesón no recibe links ni códigos");
  assert.equal((await call(env, "POST", `events/${id}/status`, { headers: staff, body: { status: "closed" } })).status, 401);
});

test("código impreso: canje único, segundo intento avisa 'ya canjeado'", async () => {
  const { env, id, staff, overview } = await setup();
  const sofia = overview.participants.find((p: any) => p.name === "Sofía Pérez");
  const helado = overview.products.find((p: any) => p.name === "Helado");

  const first = await call(env, "POST", `events/${id}/redeem`, {
    headers: staff,
    body: { code: printPayload(id, sofia.printCode), productId: helado.id, station: "Mesón 1" },
  });
  assert.equal(first.data.result, "ok");
  assert.equal(first.data.participant.name, "Sofía Pérez");
  assert.equal(first.data.remaining, 0);

  // Tipeado a mano con guion y minúsculas: mismo vale.
  const again = await call(env, "POST", `events/${id}/redeem`, {
    headers: staff,
    body: { code: formatPrintCode(sofia.printCode).toLowerCase(), productId: helado.id, station: "Mesón 2" },
  }, at(60_000));
  assert.equal(again.data.result, "already");
  assert.equal(again.data.lastStation, "Mesón 1");
});

test("producto con 2 por persona permite exactamente 2", async () => {
  const { env, id, staff, overview } = await setup();
  const tomas = overview.participants.find((p: any) => p.name === "Tomás Rojas");
  const dulce = overview.products.find((p: any) => p.name === "Dulce");
  const body = { code: tomas.printCode, productId: dulce.id };
  const results = [];
  for (let i = 0; i < 3; i++) results.push((await call(env, "POST", `events/${id}/redeem`, { headers: staff, body })).data.result);
  assert.deepEqual(results, ["ok", "ok", "already"]);
});

test("canjes simultáneos desde dos mesones: solo uno gana", async () => {
  const { env, id, staff, overview } = await setup();
  const leon = overview.participants.find((p: any) => p.name === "León Flores");
  const helado = overview.products.find((p: any) => p.name === "Helado");
  const body = { code: leon.printCode, productId: helado.id };
  const results = await Promise.all(
    Array.from({ length: 5 }, () => call(env, "POST", `events/${id}/redeem`, { headers: staff, body })),
  );
  assert.equal(results.filter((r) => r.data.result === "ok").length, 1);
});

test("vale digital: se amarra al primer teléfono y el QR vence (captura de pantalla no sirve)", async () => {
  const { env, id, admin, staff, overview } = await setup();
  const sofia = overview.participants.find((p: any) => p.name === "Sofía Pérez");
  const helado = overview.products.find((p: any) => p.name === "Helado");
  const phoneA = { "X-Device": "dispositivoAAAAAAAAAAAA" };
  const phoneB = { "X-Device": "dispositivoBBBBBBBBBBBB" };

  const openA = await call(env, "GET", `v/${sofia.token}`, { headers: phoneA });
  assert.equal(openA.status, 200);
  assert.ok(openA.data.qrKey);
  const openB = await call(env, "GET", `v/${sofia.token}`, { headers: phoneB });
  assert.equal(openB.status, 423, "otro teléfono queda bloqueado");
  assert.equal(openB.data.qrKey, undefined);

  // Captura tomada hace 2 minutos.
  const oldShot = await digitalPayload(openA.data.qrKey, openA.data.participantId, T0.getTime() - 120_000);
  const expired = await call(env, "POST", `events/${id}/redeem`, { headers: staff, body: { code: oldShot, productId: helado.id } });
  assert.equal(expired.data.result, "expired");

  // QR firmado con otra llave: inválido.
  const forged = await digitalPayload("llave-falsa", openA.data.participantId, T0.getTime());
  assert.equal((await call(env, "POST", `events/${id}/redeem`, { headers: staff, body: { code: forged, productId: helado.id } })).data.result, "invalid");

  // QR vivo con 20 s de desfase de reloj: sirve.
  const live = await digitalPayload(openA.data.qrKey, openA.data.participantId, T0.getTime() - 20_000);
  const ok = await call(env, "POST", `events/${id}/redeem`, { headers: staff, body: { code: live, productId: helado.id } });
  assert.equal(ok.data.result, "ok");

  // El vale ya muestra el canje.
  const after = await call(env, "GET", `v/${sofia.token}`, { headers: phoneA }, at(QR_WINDOW_MS));
  assert.equal(after.data.products.find((p: any) => p.name === "Helado").remaining, 0);

  // El organizador libera el teléfono y ahora puede abrirlo el B.
  assert.equal((await call(env, "POST", `events/${id}/participants/${sofia.id}/unbind`, { headers: admin })).status, 200);
  assert.equal((await call(env, "GET", `v/${sofia.token}`, { headers: phoneB })).status, 200);
});

test("reemitir invalida link y código anterior; revocar bloquea el canje", async () => {
  const { env, id, admin, staff, overview } = await setup();
  const tomas = overview.participants.find((p: any) => p.name === "Tomás Rojas");
  const helado = overview.products.find((p: any) => p.name === "Helado");

  assert.equal((await call(env, "POST", `events/${id}/participants/${tomas.id}/reissue`, { headers: admin })).status, 200);
  const old = await call(env, "POST", `events/${id}/redeem`, { headers: staff, body: { code: tomas.printCode, productId: helado.id } });
  assert.equal(old.data.result, "invalid");
  assert.equal((await call(env, "GET", `v/${tomas.token}`, { headers: { "X-Device": "dispositivoAAAAAAAAAAAA" } })).status, 404);

  const fresh = (await call(env, "GET", `events/${id}`, { headers: admin })).data.participants.find((p: any) => p.id === tomas.id);
  await call(env, "POST", `events/${id}/participants/${tomas.id}/revoke`, { headers: admin });
  const revoked = await call(env, "POST", `events/${id}/redeem`, { headers: staff, body: { code: fresh.printCode, productId: helado.id } });
  assert.equal(revoked.data.result, "revoked");
  const stats = (await call(env, "GET", `events/${id}`, { headers: admin })).data.stats;
  assert.equal(stats.participants, 2, "un vale revocado no cuenta en el total");
});

test("deshacer: el mesón tiene 2 minutos, el organizador siempre", async () => {
  const { env, id, admin, staff, overview } = await setup();
  const leon = overview.participants.find((p: any) => p.name === "León Flores");
  const helado = overview.products.find((p: any) => p.name === "Helado");
  const body = { code: leon.printCode, productId: helado.id };

  const r1 = await call(env, "POST", `events/${id}/redeem`, { headers: staff, body });
  assert.equal((await call(env, "POST", `events/${id}/redemptions/${r1.data.redemptionId}/undo`, { headers: staff }, at(30_000))).status, 200);
  const r2 = await call(env, "POST", `events/${id}/redeem`, { headers: staff, body }, at(40_000));
  assert.equal(r2.data.result, "ok", "tras deshacer se puede volver a canjear");
  assert.equal((await call(env, "POST", `events/${id}/redemptions/${r2.data.redemptionId}/undo`, { headers: staff }, at(10 * 60_000))).status, 403);
  assert.equal((await call(env, "POST", `events/${id}/redemptions/${r2.data.redemptionId}/undo`, { headers: admin }, at(10 * 60_000))).status, 200);
});

test("evento cerrado no canjea; vale de otro evento se rechaza; búsqueda y entrega manual", async () => {
  const a = await setup();
  const b = await setup();
  const helado = a.overview.products.find((p: any) => p.name === "Helado");
  const fromB = b.overview.participants[0];
  // El vale de B no existe en A (los eventos usan bases separadas en este test), pero el prefijo de evento delata el cruce.
  const cross = await call(a.env, "POST", `events/${a.id}/redeem`, { headers: a.staff, body: { code: printPayload(b.id, fromB.printCode), productId: helado.id } });
  assert.equal(cross.data.result, "wrong_event");

  const search = await call(a.env, "GET", `events/${a.id}/participants?q=sof`, { headers: a.staff });
  assert.equal(search.data.participants.length, 1);
  const manual = await call(a.env, "POST", `events/${a.id}/redeem`, {
    headers: a.staff,
    body: { participantId: search.data.participants[0].id, manual: true, productId: helado.id },
  });
  assert.equal(manual.data.result, "ok");
  assert.equal(manual.data.method, "manual");

  await call(a.env, "POST", `events/${a.id}/status`, { headers: a.admin, body: { status: "closed" } });
  const tomas = a.overview.participants.find((p: any) => p.name === "Tomás Rojas");
  assert.equal((await call(a.env, "POST", `events/${a.id}/redeem`, { headers: a.staff, body: { code: tomas.printCode, productId: helado.id } })).data.result, "closed");
});

test("rotar la llave del mesón deja fuera a la anterior", async () => {
  const { env, id, admin, staff } = await setup();
  const rotated = await call(env, "POST", `events/${id}/staff-key`, { headers: admin });
  assert.equal((await call(env, "GET", `events/${id}`, { headers: staff })).status, 401);
  assert.equal((await call(env, "GET", `events/${id}`, { headers: { "X-Staff-Key": rotated.data.staffKey } })).status, 200);
});

test("agregar participantes después", async () => {
  const { env, id, admin } = await setup();
  const r = await call(env, "POST", `events/${id}/participants`, { headers: admin, body: { participants: ["Nueva Niña", "Nuevo Niño"] } });
  assert.equal(r.status, 201);
  const o = (await call(env, "GET", `events/${id}`, { headers: admin })).data;
  assert.equal(o.participants.length, 5);
  assert.equal(new Set(o.participants.map((p: any) => p.printCode)).size, 5);
});

async function setupCasas() {
  const env: Env = { DB: createTestDb() };
  const session = await loginAs(env);
  const created = await call(env, "POST", "events", {
    headers: session,
    body: {
      name: "Navidad condominio",
      products: [{ name: "Helado", emoji: "🍦", qty: 1 }],
      participants: [
        { name: "Casa 1B", units: 3, phone: "9 1234 5678" },
        { name: "Casa 2", units: 4, phone: "+56 9 8765 4321" },
        "Casa 3 2",
      ],
    },
  });
  assert.equal(created.status, 201);
  const id = created.data.event.id as string;
  const overview = (await call(env, "GET", `events/${id}`, { headers: session })).data;
  const house = (name: string) => overview.participants.find((p: any) => p.name === name);
  return { env, id, session, overview, house, helado: overview.products[0].id as string, code: overview.event.publicCode as string };
}

test("casas: cada casa tiene tantos vales como niños y su teléfono queda normalizado", async () => {
  const { overview, house } = await setupCasas();
  assert.equal(house("Casa 1B").units, 3);
  assert.equal(house("Casa 1B").phone, "56912345678");
  assert.equal(house("Casa 2").phone, "56987654321");
  assert.equal(house("Casa 3").units, 2, "acepta líneas tipo 'Casa 3 2'");
  assert.equal(house("Casa 3").phone, null);
  assert.equal(overview.stats.participants, 3);
  assert.equal(overview.stats.kids, 9);
  assert.equal(overview.stats.products[0].total, 9);
});

test("link de la casa: amarrado al primer teléfono, exige el QR del mesón y no pasa del tope", async () => {
  const { env, id, session, house, helado, code } = await setupCasas();
  const casa = house("Casa 1B");
  const phoneA = { "X-Device": "A".repeat(24) };
  const phoneB = { "X-Device": "B".repeat(24) };

  const info = await call(env, "GET", `h/${casa.token}`, { headers: phoneA });
  assert.equal(info.status, 200);
  assert.equal(info.data.house.units, 3);
  assert.equal(info.data.products[0].remaining, 3);

  // Otro teléfono abre el mismo link: no puede canjear y el organizador lo ve.
  assert.equal((await call(env, "GET", `h/${casa.token}`, { headers: phoneB })).status, 423);
  const locked = await call(env, "POST", `h/${casa.token}/claim`, { headers: phoneB, body: { code, productId: helado } });
  assert.equal(locked.data.result, "locked");
  const ov = (await call(env, "GET", `events/${id}`, { headers: session })).data;
  const seen = ov.participants.find((p: any) => p.id === casa.id);
  assert.ok(seen.openedAt && seen.otherDeviceAt);

  // Sin el QR del mesón (o con otro) no canjea.
  assert.equal((await call(env, "POST", `h/${casa.token}/claim`, { headers: phoneA, body: { code: "OTRO123456", productId: helado } })).data.result, "wrong_qr");

  const two = await call(env, "POST", `h/${casa.token}/claim`, {
    headers: phoneA,
    body: { code: `https://canjea-usiv.pages.dev/c/${code}`, productId: helado, count: 2 },
  });
  assert.equal(two.data.result, "ok");
  assert.equal(two.data.count, 2);
  assert.equal(two.data.remaining, 1);
  const rest = await call(env, "POST", `h/${casa.token}/claim`, { headers: phoneA, body: { code, productId: helado, count: 5 } });
  assert.equal(rest.data.count, 1, "nunca pasa de los vales de la casa");
  assert.equal(rest.data.remaining, 0);
  assert.equal((await call(env, "POST", `h/${casa.token}/claim`, { headers: phoneA, body: { code, productId: helado } })).data.result, "already");

  // Los vales de otra casa no se tocan.
  const casa2 = house("Casa 2");
  const other = await call(env, "GET", `h/${casa2.token}`, { headers: phoneA });
  assert.equal(other.data.products[0].remaining, 4);

  // El organizador libera el link (cambio de teléfono).
  await call(env, "POST", `events/${id}/participants/${casa.id}/unbind`, { headers: session });
  assert.equal((await call(env, "GET", `h/${casa.token}`, { headers: phoneB })).status, 200);
  assert.equal((await call(env, "GET", "h/noexiste")).status, 404);
});

test("QR del afiche: no deja elegir casa ni expone la lista", async () => {
  const { env, house, helado, code } = await setupCasas();
  const info = await call(env, "GET", `c/${code}`);
  assert.equal(info.status, 200);
  assert.equal(info.data.participants, undefined);
  const r = await call(env, "POST", `c/${code}/claim`, {
    headers: { "X-Device": "C".repeat(24) },
    body: { participantId: house("Casa 3").id, productId: helado },
  });
  assert.equal(r.data.result, "use_link");
  assert.equal((await call(env, "GET", "c/NOEXISTE1234")).status, 404);
});

test("organizador: corrige niños y teléfono, marca invitada y el tope cambia", async () => {
  const { env, id, session, house, helado, code } = await setupCasas();
  const casa = house("Casa 3");
  const bad = await call(env, "POST", `events/${id}/participants/${casa.id}/edit`, { headers: session, body: { units: 1, phone: "123" } });
  assert.equal(bad.status, 422);
  const ok = await call(env, "POST", `events/${id}/participants/${casa.id}/edit`, { headers: session, body: { units: 1, phone: "912345670" } });
  assert.equal(ok.data.phone, "56912345670");
  await call(env, "POST", `events/${id}/participants/${casa.id}/invited`, { headers: session });
  const ov = (await call(env, "GET", `events/${id}`, { headers: session })).data;
  assert.ok(ov.participants.find((p: any) => p.id === casa.id).invitedAt);
  const phone = { "X-Device": "E".repeat(24) };
  const r = await call(env, "POST", `h/${casa.token}/claim`, { headers: phone, body: { code, productId: helado, count: 2 } });
  assert.equal(r.data.count, 1);
  // Un organizador cualquiera sin sesión no puede editar.
  assert.equal((await call(env, "POST", `events/${id}/participants/${casa.id}/edit`, { body: { units: 9 } })).status, 401);
});

test("tope de casas por teléfono se configura por evento", async () => {
  const { env, id, session, overview } = await setup({ perDeviceLimit: 3 });
  assert.equal(overview.event.perDeviceLimit, 3);
  const s = await call(env, "POST", `events/${id}/settings`, { headers: session, body: { perDeviceLimit: 2 } });
  assert.equal(s.data.perDeviceLimit, 2);
});

test("ingreso: contraseña, bloqueo por intentos, sesión y salida", async () => {
  const env: Env = { DB: createTestDb() };
  const session = await loginAs(env, "owner", "Cristian");
  const me = await call(env, "GET", "auth/me", { headers: session });
  assert.deepEqual([me.data.user.username, me.data.user.role], ["cristian", "owner"]);
  assert.equal((await call(env, "GET", "auth/me")).data.user, null);

  const bad = await call(env, "POST", "auth/login", { body: { username: "cristian", password: "otra-clave" } });
  assert.equal(bad.status, 401);
  const unknown = await call(env, "POST", "auth/login", { body: { username: "nadie", password: "x" } });
  assert.equal(unknown.data.error, bad.data.error, "mismo mensaje si el usuario no existe");

  const res = await handle(req("POST", "auth/login", { body: { username: " CRISTIAN ", password: "clave-segura-1" } }), env, ["auth", "login"], T0);
  assert.equal(res.status, 200);
  const cookie = res.headers.get("Set-Cookie") ?? "";
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(cookie, /Secure/);
  assert.doesNotMatch(JSON.stringify(await res.json()), /pass/);

  for (let i = 0; i < 8; i++) await call(env, "POST", "auth/login", { body: { username: "cristian", password: "mala" } });
  const locked = await call(env, "POST", "auth/login", { body: { username: "cristian", password: "clave-segura-1" } });
  assert.equal(locked.status, 429, "8 fallos bloquean aunque después acierte");
  const later = await call(env, "POST", "auth/login", { body: { username: "cristian", password: "clave-segura-1" } }, at(16 * 60_000));
  assert.equal(later.status, 200, "pasados 15 minutos vuelve a entrar");

  await call(env, "POST", "auth/logout", { headers: session });
  assert.equal((await call(env, "GET", "auth/me", { headers: session })).data.user, null);
});

test("invitaciones: un solo uso; solo el administrador invita y ve usuarios", async () => {
  const env: Env = { DB: createTestDb() };
  const owner = await loginAs(env, "owner", "cristian");
  const inv = await call(env, "POST", "admin/invites", { headers: owner, body: { role: "organizer" } });
  assert.equal(inv.status, 201);
  const code = inv.data.code as string;
  assert.equal((await call(env, "GET", `auth/invite/${code}`)).data.valid, true);
  const act = await call(env, "POST", "auth/activate", { body: { code, username: "esposa", password: "corta" } });
  assert.equal(act.status, 422, "contraseña corta");
  assert.equal((await call(env, "POST", "auth/activate", { body: { code, username: "cristian", password: "clave-larga-2" } })).status, 409);
  assert.equal((await call(env, "POST", "auth/activate", { body: { code, username: "esposa", password: "clave-larga-2" } })).status, 201);
  assert.equal((await call(env, "POST", "auth/activate", { body: { code, username: "otra", password: "clave-larga-3" } })).status, 410, "segundo uso");
  assert.equal((await call(env, "GET", `auth/invite/${code}`)).data.valid, false);

  const login = await handle(req("POST", "auth/login", { body: { username: "esposa", password: "clave-larga-2" } }), env, ["auth", "login"], T0);
  const org = { Cookie: (login.headers.get("Set-Cookie") ?? "").split(";")[0] };
  assert.equal((await call(env, "GET", "admin/users", { headers: org })).status, 403);
  assert.equal((await call(env, "POST", "admin/invites", { headers: org, body: {} })).status, 403);
  const users = await call(env, "GET", "admin/users", { headers: owner });
  assert.deepEqual(users.data.users.map((u: any) => u.username), ["cristian", "esposa"]);

  // Desactivar corta la sesión del organizador.
  const esposaId = users.data.users[1].id;
  await call(env, "POST", `admin/users/${esposaId}/status`, { headers: owner, body: { status: "disabled" } });
  assert.equal((await call(env, "GET", "auth/me", { headers: org })).data.user, null);
  assert.equal((await call(env, "POST", `admin/users/${users.data.users[0].id}/status`, { headers: owner, body: { status: "disabled" } })).status, 422);
});

test("cada organizador ve y maneja solo sus eventos; el administrador ve todos", async () => {
  const { env, id } = await setup();
  const other = await loginAs(env, "organizer", "otro");
  assert.equal((await call(env, "GET", `events/${id}`, { headers: other })).status, 401);
  assert.equal((await call(env, "GET", "admin/events", { headers: other })).data.events.length, 0);
  const owner = await loginAs(env, "owner", "jefe");
  const all = await call(env, "GET", "admin/events", { headers: owner });
  assert.equal(all.data.events.length, 1);
  assert.equal(all.data.events[0].kids, 3);
  assert.equal((await call(env, "GET", `events/${id}`, { headers: owner })).status, 200);
});

test("catálogo: alimentos y tipos de evento; solo el administrador lo cambia", async () => {
  const env: Env = { DB: createTestDb() };
  const owner = await loginAs(env, "owner", "cristian");
  const org = await loginAs(env, "organizer", "esposa");
  assert.equal((await call(env, "GET", "admin/catalog")).status, 401);
  const cat = await call(env, "GET", "admin/catalog", { headers: org });
  assert.ok(cat.data.products.some((p: any) => p.name === "Helado"));
  assert.ok(cat.data.types.some((t: any) => t.name === "Fiesta de Navidad"));
  assert.equal((await call(env, "POST", "admin/catalog", { headers: org, body: { kind: "product", name: "Torta" } })).status, 403);
  const add = await call(env, "POST", "admin/catalog", { headers: owner, body: { kind: "product", name: "Torta", emoji: "🎂" } });
  assert.equal(add.status, 201);
  await call(env, "POST", `admin/catalog/${add.data.item.id}/delete`, { headers: owner });
  assert.ok(!(await call(env, "GET", "admin/catalog", { headers: owner })).data.products.some((p: any) => p.name === "Torta"));
});

test("pedidos con cuerpo desde otro sitio se rechazan", async () => {
  const env: Env = { DB: createTestDb() };
  const res = await call(env, "POST", "auth/login", { headers: { Origin: "https://malo.example" }, body: { username: "a", password: "b" } });
  assert.equal(res.status, 403);
});
