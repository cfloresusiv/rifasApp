/* eslint-disable @typescript-eslint/no-explicit-any -- respuestas JSON en pruebas */
import { test } from "node:test";
import assert from "node:assert/strict";
import { handle, type Env } from "../server/vales/api.ts";
import { digitalPayload, printPayload, formatPrintCode, QR_WINDOW_MS } from "../server/vales/crypto.ts";
import { createTestDb } from "./d1-shim.ts";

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

async function setup() {
  const env: Env = { DB: createTestDb() };
  const created = await call(env, "POST", "events", {
    body: {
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
  return { env, id: event.id as string, admin, staff, overview: overview.data };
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
  assert.equal((await call(env, "POST", "events", { body: { name: "", products: [], participants: [] } })).status, 422);
  assert.equal((await call(env, "POST", "events", { body: { name: "X", products: [{ name: "Helado" }], participants: [] } })).status, 422);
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

test("QR único del evento: el papá elige a su hijo y canjea una sola vez", async () => {
  const { env, overview } = await setup();
  const code = overview.event.publicCode as string;
  assert.ok(code && code.length >= 10);
  const phoneA = { "X-Device": "A".repeat(24) };
  const phoneB = { "X-Device": "B".repeat(24) };
  const helado = overview.products.find((p: any) => p.name === "Helado").id;
  const sofia = overview.participants.find((p: any) => p.name === "Sofía Pérez").id;
  const tomas = overview.participants.find((p: any) => p.name === "Tomás Rojas").id;

  const info = await call(env, "GET", `c/${code}`, { headers: phoneA });
  assert.equal(info.status, 200);
  assert.equal(info.data.participants.length, 3);
  assert.equal(info.data.participants[0].token, undefined, "no expone tokens ni códigos");
  assert.deepEqual(info.data.mine, []);

  const ok = await call(env, "POST", `c/${code}/claim`, { headers: phoneA, body: { participantId: sofia, productId: helado } });
  assert.equal(ok.data.result, "ok");
  assert.equal(ok.data.participant.name, "Sofía Pérez");
  assert.equal(ok.data.remaining, 0);

  // Otro teléfono intenta lo mismo: ya canjeado.
  const again = await call(env, "POST", `c/${code}/claim`, { headers: phoneB, body: { participantId: sofia, productId: helado } });
  assert.equal(again.data.result, "already");
  assert.ok(again.data.lastAt);

  // El mismo teléfono no puede canjear por otro niño.
  const other = await call(env, "POST", `c/${code}/claim`, { headers: phoneA, body: { participantId: tomas, productId: helado } });
  assert.equal(other.data.result, "device_limit");
  assert.equal(other.data.claimedFor, "Sofía Pérez");

  // Sí puede pedir el 2.º dulce de su propia hija.
  const dulce = overview.products.find((p: any) => p.name === "Dulce").id;
  assert.equal((await call(env, "POST", `c/${code}/claim`, { headers: phoneA, body: { participantId: sofia, productId: dulce } })).data.result, "ok");
  assert.equal((await call(env, "POST", `c/${code}/claim`, { headers: phoneA, body: { participantId: sofia, productId: dulce } })).data.result, "ok");
  assert.equal((await call(env, "POST", `c/${code}/claim`, { headers: phoneA, body: { participantId: sofia, productId: dulce } })).data.result, "already");

  const after = await call(env, "GET", `c/${code}`, { headers: phoneA });
  assert.equal(after.data.mine.length, 3);
  assert.equal(after.data.participants.find((p: any) => p.id === sofia).used[helado], 1);
  assert.equal(after.data.stats.products.find((p: any) => p.id === helado).delivered, 1);
});

test("QR único: sin teléfono identificado, evento cerrado o código falso", async () => {
  const { env, id, admin, overview } = await setup();
  const code = overview.event.publicCode as string;
  const helado = overview.products[0].id;
  const sofia = overview.participants[0].id;
  assert.equal((await call(env, "POST", `c/${code}/claim`, { body: { participantId: sofia, productId: helado } })).status, 400);
  assert.equal((await call(env, "GET", "c/NOEXISTE1234")).status, 404);
  await call(env, "POST", `events/${id}/status`, { headers: admin, body: { status: "closed" } });
  const closed = await call(env, "POST", `c/${code}/claim`, { headers: { "X-Device": "C".repeat(24) }, body: { participantId: sofia, productId: helado } });
  assert.equal(closed.data.result, "closed");
});
