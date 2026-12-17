import {
  AlertTriangle,
  Download,
  Link2,
  Pencil,
  Lock,
  MessageCircle,
  Printer,
  RefreshCw,
  ScanLine,
  Search,
  Smartphone,
  UserPlus,
  X,
  QrCode as QrCodeIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { formatPrintCode } from "../../../server/vales/crypto.ts";
import { valesApi, ValesError, type AdminOverview, type AdminParticipant } from "@/vales/api";
import { rememberEvent, saveKey, staffLink, takeKey } from "@/vales/keys";
import { loginPath } from "@/vales/session";
import { formatPhone, houseInviteMessage, houseLabel, houseLink, normalizePhone, parseHouses, whatsappTo } from "@/vales/houses";
import { QrCode } from "@/vales/QrCode";
import {
  Button,
  Card,
  CopyButton,
  Divider,
  EmptyState,
  NavBar,
  Pill,
  Ring,
  Screen,
  SectionLabel,
  Segmented,
  Spinner,
  Stepper,
  inputClass,
  cx,
  dateLabel,
  timeOf,
} from "@/vales/ui";

const RING_COLORS = ["#34c759", "#ff9f0a", "#0a84ff", "#bf5af2", "#ff375f", "#64d2ff"];

function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 backdrop-blur-[2px] md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label={title}
        className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-[#f5f5f7] px-4 pb-[max(env(safe-area-inset-bottom),20px)] pt-3 shadow-2xl md:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-black/15 md:hidden" />
        <div className="mb-3 flex items-center justify-between px-1">
          <div className="text-[20px] font-semibold tracking-tight">{title}</div>
          <button aria-label="Cerrar" onClick={onClose} className="rounded-full bg-black/[0.06] p-1.5 text-[#6e6e73]">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function RowButton({ icon, label, onClick, tone = "default", detail }: { icon: ReactNode; label: string; onClick: () => void; tone?: "default" | "danger"; detail?: string }) {
  return (
    <button onClick={onClick} className={cx("flex w-full items-center gap-3 px-4 py-3 text-left text-[17px] active:bg-black/[0.04]", tone === "danger" ? "text-[#ff3b30]" : "text-[#1d1d1f]")}>
      <span className={tone === "danger" ? "text-[#ff3b30]" : "text-[#0071e3]"}>{icon}</span>
      <span className="flex-1">{label}</span>
      {detail && <span className="text-[13px] text-[#86868b]">{detail}</span>}
    </button>
  );
}

function whatAll(data: AdminOverview) {
  return data.products.map((p) => `${p.emoji} ${p.name.toLowerCase()}`).join(" y ");
}

function inviteText(data: AdminOverview, p: AdminParticipant) {
  const what = whatAll(data);
  return houseInviteMessage({ eventName: data.event.name, house: p.name, units: p.units, what, link: houseLink(p.token) });
}

function toCsv(data: AdminOverview) {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const header = ["Casa", "Niños", "Teléfono", "Estado", "Invitada", "Abrió el link", "Link personal", ...data.products.map((p) => `${p.name} retirados`)];
  const rows = data.participants.map((p) => [
    houseLabel(p.name),
    String(p.units),
    formatPhone(p.phone),
    p.status === "active" ? "Activa" : "Anulada",
    p.invitedAt ? "Sí" : "No",
    p.openedAt ? "Sí" : "No",
    houseLink(p.token),
    ...p.products.map((x) => `${x.used}/${x.qty}`),
  ]);
  return [header, ...rows].map((r) => r.map((c) => esc(String(c))).join(";")).join("\n");
}

export default function ValesAdmin() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const [adminKey] = useState(() => takeKey("admin", id));
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<ValesError | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "uninvited" | "pending" | "done">("all");
  const [selected, setSelected] = useState<AdminParticipant | null>(null);
  const [sheet, setSheet] = useState<null | "welcome" | "meson" | "add" | "invite">(params.get("nuevo") ? "welcome" : null);
  const [staffKey, setStaffKey] = useState(() => localStorage.getItem(`vales:staff:${id}`));
  const [addText, setAddText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ units: number; phone: string } | null>(null);
  const [skipped, setSkipped] = useState<Set<string>>(() => new Set());

  const load = useCallback(async () => {
    try {
      const d = await valesApi<AdminOverview>(`events/${id}`, { adminKey });
      setData(d);
      setError(null);
      rememberEvent({ id: d.event.id, name: d.event.name, createdAt: d.event.createdAt });
      setSelected((s) => (s ? (d.participants.find((p) => p.id === s.id) ?? null) : s));
    } catch (e) {
      if (e instanceof ValesError) setError(e);
    }
  }, [adminKey, id]);

  useEffect(() => {
    load();
    const t = window.setInterval(() => document.visibilityState === "visible" && load(), 5000);
    return () => window.clearInterval(t);
  }, [load]);

  const act = useCallback(
    async (label: string, path: string, body?: unknown) => {
      setBusy(label);
      try {
        await valesApi(`events/${id}/${path}`, { method: "POST", body: body ?? {}, adminKey });
        await load();
      } catch (e) {
        alert(e instanceof ValesError ? e.message : "No se pudo completar.");
      } finally {
        setBusy(null);
      }
    },
    [adminKey, id, load],
  );

  const list = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLocaleLowerCase("es");
    return data.participants.filter((p) => {
      if (q && !`${houseLabel(p.name)} ${p.phone ?? ""}`.toLocaleLowerCase("es").includes(q)) return false;
      const done = p.products.every((x) => x.remaining === 0);
      if (filter === "uninvited") return !p.invitedAt && p.status === "active";
      if (filter === "pending") return !done && p.status === "active";
      if (filter === "done") return done;
      return true;
    });
  }, [data, query, filter]);

  if (error?.status === 401) {
    return (
      <Screen>
        <NavBar />
        <EmptyState
          icon={<Lock className="mx-auto h-12 w-12 text-[#86868b]" />}
          title="Ingresa para ver este evento"
          body="El panel solo lo ven quien creó el evento y el administrador."
          action={
            <Link to={loginPath()} className="inline-flex h-11 items-center rounded-full bg-[#0071e3] px-6 text-[17px] font-medium text-white">
              Ingresar
            </Link>
          }
        />
      </Screen>
    );
  }
  if (error?.status === 404) {
    return (
      <Screen>
        <NavBar />
        <EmptyState icon="🤔" title="No encontramos este evento" />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen>
        <NavBar />
        <Spinner />
      </Screen>
    );
  }

  const { event, stats } = data;
  const closed = event.status === "closed";
  const revoked = data.participants.filter((p) => p.status === "revoked").length;
  const active = data.participants.filter((p) => p.status === "active");
  const invited = active.filter((p) => p.invitedAt).length;
  const opened = active.filter((p) => p.openedAt).length;
  const finished = active.filter((p) => p.products.every((x) => x.remaining === 0)).length;
  const withPhone = active.filter((p) => p.phone).length;
  const toInvite = active.filter((p) => p.phone && !p.invitedAt && !skipped.has(p.id));
  const nextInvite = toInvite[0] ?? null;

  async function rotateStaff() {
    if (!confirm("El link anterior del mesón dejará de funcionar. ¿Generar uno nuevo?")) return;
    setBusy("staff");
    try {
      const r = await valesApi<{ staffKey: string }>(`events/${id}/staff-key`, { method: "POST", body: {}, adminKey });
      saveKey("staff", id, r.staffKey);
      setStaffKey(r.staffKey);
    } finally {
      setBusy(null);
    }
  }

  function downloadCsv() {
    const blob = new Blob(["﻿" + toCsv(data!)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `vales-${event.name.replace(/[^\w-]+/g, "-").toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <Screen>
      <NavBar
        back="/vales"
        right={
          <Link to={`/vales/e/${id}/meson`} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#0071e3] px-3.5 text-[14px] font-medium text-white">
            <ScanLine className="h-4 w-4" /> Mesón
          </Link>
        }
      />
      <main className="mx-auto max-w-3xl px-5 pb-24 pt-6">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold uppercase tracking-wide text-[#6e6e73]">
              {[event.orgName, dateLabel(event.eventDate)].filter(Boolean).join(" · ") || "Evento"}
            </div>
            <h1 className="text-[34px] font-bold leading-[1.1] tracking-tight">{event.name}</h1>
          </div>
          <Pill tone={closed ? "gray" : "green"}>{closed ? "Cerrado" : "● En curso"}</Pill>
        </div>

        <Card className="mt-6 p-5">
          <div className="flex flex-wrap items-center gap-6">
            {stats.products.map((p, i) => (
              <div key={p.id} className="flex items-center gap-3">
                <Ring value={p.delivered} total={p.total} color={RING_COLORS[i % RING_COLORS.length]}>
                  <span className="text-2xl">{p.emoji}</span>
                </Ring>
                <div>
                  <div className="text-[28px] font-bold leading-none tracking-tight tabular-nums">
                    {p.delivered}
                    <span className="text-[17px] font-medium text-[#86868b]"> / {p.total}</span>
                  </div>
                  <div className="mt-1 text-[13px] text-[#6e6e73]">
                    {p.name} · quedan {p.remaining}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[
              { n: invited, label: "invitadas" },
              { n: opened, label: "abrieron el link" },
              { n: finished, label: "retiraron todo" },
            ].map((x) => (
              <div key={x.label} className="rounded-[14px] bg-black/[0.03] px-2 py-2.5">
                <div className="text-[22px] font-bold leading-none tabular-nums">
                  {x.n}
                  <span className="text-[14px] font-medium text-[#86868b]"> / {active.length}</span>
                </div>
                <div className="mt-1 text-[12px] text-[#6e6e73]">{x.label}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 text-[13px] text-[#86868b]">
            {active.length} casas · {stats.kids ?? active.reduce((n, p) => n + p.units, 0)} niños{revoked ? ` · ${revoked} anulada(s)` : ""} · se actualiza solo
          </div>
        </Card>

        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
          <QuickAction icon={<MessageCircle className="h-5 w-5" />} label="Invitar por WhatsApp" onClick={() => setSheet("invite")} />
          <QuickAction icon={<QrCodeIcon className="h-5 w-5" />} label="Afiche con QR" to={`/vales/e/${id}/afiche`} />
          <QuickAction icon={<ScanLine className="h-5 w-5" />} label="Link del mesón" onClick={() => setSheet("meson")} />
          <QuickAction icon={<UserPlus className="h-5 w-5" />} label="Agregar casas" onClick={() => setSheet("add")} />
          <QuickAction icon={<Printer className="h-5 w-5" />} label="Imprimir vales" to={`/vales/e/${id}/imprimir`} />
          <QuickAction icon={<Download className="h-5 w-5" />} label="Exportar CSV" onClick={downloadCsv} />
        </div>

        <Card className="mt-4 p-4">
          <div className="text-[17px] font-semibold">Invitar a las casas</div>
          <p className="mt-1 text-[15px] leading-snug text-[#6e6e73]">
            {invited} de {active.length} invitadas. A cada casa le llega su link personal por WhatsApp; con él escanean el QR del mesón. Nadie puede usar los vales de otra casa.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="success" onClick={() => setSheet("invite")}>
              <MessageCircle className="h-4 w-4" /> {toInvite.length ? `Invitar (${toInvite.length} pendientes)` : "Invitar por WhatsApp"}
            </Button>
          </div>
          {withPhone < active.length && (
            <p className="mt-2 text-[13px] text-[#86868b]">{active.length - withPhone} casa(s) sin teléfono: abre la casa y copia su link.</p>
          )}
        </Card>

        <SectionLabel>Casas</SectionLabel>
        <div className="mb-3 flex flex-col gap-3 md:flex-row">
          <div className="flex flex-1 items-center gap-2 rounded-[10px] bg-[#767680]/[0.12] px-3 py-2">
            <Search className="h-4 w-4 text-[#86868b]" />
            <input className="w-full bg-transparent text-[17px] placeholder:text-[#86868b] focus:outline-none" placeholder="Buscar" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="md:w-96">
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "Todas" },
                { value: "uninvited", label: "Sin invitar" },
                { value: "pending", label: "Por retirar" },
                { value: "done", label: "Listas" },
              ]}
            />
          </div>
        </div>
        <Card>
          {list.length === 0 && <div className="px-4 py-8 text-center text-[15px] text-[#86868b]">Sin resultados</div>}
          {list.map((p, i) => (
            <div key={p.id}>
              {i > 0 && <Divider />}
              <button
                onClick={() => {
                  setSelected(p);
                  setEditing(null);
                }}
                className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-black/[0.03]"
              >
                <div className="min-w-0 flex-1">
                  <div className={cx("truncate text-[17px]", p.status === "revoked" && "text-[#86868b] line-through")}>
                    {houseLabel(p.name)} <span className="text-[15px] text-[#86868b]">· {p.units} {p.units === 1 ? "niño" : "niños"}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[#86868b]">
                    <span>{p.phone ? formatPhone(p.phone) : "sin teléfono"}</span>
                    {p.invitedAt && <span className="text-[#0071e3]">invitada</span>}
                    {p.openedAt && (
                      <span className="inline-flex items-center gap-0.5 text-[#34a853]">
                        <Smartphone className="h-3 w-3" /> abrió
                      </span>
                    )}
                    {p.otherDeviceAt && (
                      <span className="inline-flex items-center gap-0.5 text-[#ff9f0a]">
                        <AlertTriangle className="h-3 w-3" /> otro teléfono
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  {p.products.map((x) => (
                    <span
                      key={x.id}
                      title={`${x.name}: ${x.used}/${x.qty}`}
                      className={cx(
                        "flex h-8 min-w-8 items-center justify-center rounded-full px-1.5 text-[15px]",
                        x.remaining === 0 ? "bg-[#34c759]/15" : "bg-black/[0.04] grayscale-[60%] opacity-60",
                      )}
                    >
                      {x.emoji}
                      {x.qty > 0 && <span className="ml-0.5 text-[11px] font-semibold tabular-nums text-[#6e6e73]">{x.used}/{x.qty}</span>}
                    </span>
                  ))}
                </div>
              </button>
            </div>
          ))}
        </Card>

        {data.activity.length > 0 && (
          <>
            <SectionLabel>Últimos canjes</SectionLabel>
            <Card>
              {data.activity.slice(0, 10).map((a, i) => (
                <div key={a.id}>
                  {i > 0 && <Divider />}
                  <div className="flex items-center gap-3 px-4 py-2.5">
                    <span className="text-xl">{a.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px]">{houseLabel(a.participant)}</div>
                      <div className="text-[12px] text-[#86868b]">
                        {a.method === "self" ? "Link de la casa + QR del mesón" : `${a.station ?? "Mesón"} · ${a.method === "qr" ? "QR del celular" : a.method === "print" ? "Vale impreso" : "Entrega manual"}`}
                      </div>
                    </div>
                    <div className="text-[13px] tabular-nums text-[#86868b]">{timeOf(a.at)}</div>
                  </div>
                </div>
              ))}
            </Card>
          </>
        )}

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button variant={closed ? "primary" : "danger"} loading={busy === "status"} onClick={() => act("status", "status", { status: closed ? "active" : "closed" })}>
            {closed ? "Reabrir evento" : "Cerrar evento"}
          </Button>
        </div>
        <p className="mt-2 text-center text-[13px] text-[#86868b]">Con el evento cerrado, el mesón no puede canjear.</p>
      </main>

      {/* Ficha de la casa */}
      <Sheet open={!!selected} onClose={() => setSelected(null)} title={selected ? houseLabel(selected.name) : ""}>
        {selected && (
          <>
            <Card className="mb-3 p-4">
              <div className="flex flex-wrap gap-2">
                {selected.products.map((x) => (
                  <Pill key={x.id} tone={x.remaining === 0 ? "green" : "gray"}>
                    {x.emoji} {x.name} {x.used}/{x.qty}
                    {x.lastAt ? ` · ${timeOf(x.lastAt)}` : ""}
                  </Pill>
                ))}
                {selected.status === "revoked" && <Pill tone="red">Anulada</Pill>}
              </div>
              <div className="mt-3 space-y-1 text-[13px] leading-snug text-[#6e6e73]">
                <div>
                  {selected.units} {selected.units === 1 ? "niño" : "niños"} · {selected.phone ? formatPhone(selected.phone) : "sin teléfono"}
                </div>
                <div>
                  {selected.invitedAt ? `Invitada a las ${timeOf(selected.invitedAt)}` : "Aún sin invitar"} ·{" "}
                  {selected.openedAt ? `abrió el link a las ${timeOf(selected.openedAt)}` : "aún no abre el link"}
                </div>
                <div>
                  Código impreso <span className="font-mono font-semibold tracking-wider text-[#1d1d1f]">{formatPrintCode(selected.printCode)}</span>
                </div>
              </div>
              {selected.otherDeviceAt && (
                <div className="mt-3 flex items-start gap-2 rounded-[12px] bg-[#ff9f0a]/12 px-3 py-2 text-[13px] leading-snug text-[#9a5b00]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  Otro teléfono intentó usar este link a las {timeOf(selected.otherDeviceAt)} y no pudo canjear. Si la familia cambió de celular, libera el teléfono.
                </div>
              )}
            </Card>
            <Card className="mb-3 overflow-hidden">
              <a
                href={selected.phone ? whatsappTo(selected.phone, inviteText(data, selected)) : `https://wa.me/?text=${encodeURIComponent(inviteText(data, selected))}`}
                target="_blank"
                rel="noreferrer"
                onClick={() => act("invited", `participants/${selected.id}/invited`)}
                className="flex items-center gap-3 px-4 py-3 text-[17px] active:bg-black/[0.04]"
              >
                <MessageCircle className="h-5 w-5 text-[#34c759]" />
                <span className="flex-1">{selected.invitedAt ? "Enviar de nuevo por WhatsApp" : "Invitar por WhatsApp"}</span>
                {selected.phone && <span className="text-[13px] text-[#86868b]">{formatPhone(selected.phone)}</span>}
              </a>
              <Divider />
              <div className="flex items-center gap-3 px-4 py-2.5">
                <Link2 className="h-5 w-5 text-[#0071e3]" />
                <span className="flex-1 text-[17px]">Link personal</span>
                <CopyButton text={houseLink(selected.token)} />
              </div>
            </Card>
            <Card className="mb-3 overflow-hidden">
              {editing ? (
                <div className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex-1 text-[17px]">Niños</div>
                    <Stepper label="Niños" value={editing.units} min={1} max={30} onChange={(n) => setEditing({ ...editing, units: n })} />
                  </div>
                  <label className="mt-3 block text-[13px] text-[#6e6e73]">
                    Teléfono WhatsApp
                    <input
                      className={cx(inputClass, "mt-1")}
                      inputMode="tel"
                      placeholder="+56 9 1234 5678"
                      value={editing.phone}
                      onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                    />
                  </label>
                  {editing.phone.trim() && !normalizePhone(editing.phone) && (
                    <p className="mt-1 text-[13px] text-[#ff3b30]">Ese teléfono no parece válido.</p>
                  )}
                  <div className="mt-3 flex gap-2">
                    <Button
                      size="sm"
                      loading={busy === "edit"}
                      disabled={!!editing.phone.trim() && !normalizePhone(editing.phone)}
                      onClick={async () => {
                        await act("edit", `participants/${selected.id}/edit`, { units: editing.units, phone: editing.phone.trim() || null });
                        setEditing(null);
                      }}
                    >
                      Guardar
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setEditing(null)}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <RowButton
                  icon={<Pencil className="h-5 w-5" />}
                  label="Editar niños y teléfono"
                  onClick={() => setEditing({ units: selected.units, phone: selected.phone ? formatPhone(selected.phone) : "" })}
                />
              )}
            </Card>
            <Card className="overflow-hidden">
              {selected.deviceBound && (
                <>
                  <RowButton icon={<Smartphone className="h-5 w-5" />} label="Liberar teléfono" detail="si cambió de celular" onClick={() => act("unbind", `participants/${selected.id}/unbind`)} />
                  <Divider />
                </>
              )}
              <RowButton
                icon={<RefreshCw className={cx("h-5 w-5", busy === "reissue" && "animate-spin")} />}
                label="Generar link nuevo"
                detail="el anterior deja de servir"
                onClick={() =>
                  confirm(`¿Generar un link nuevo para ${houseLabel(selected.name)}? El link anterior y el código impreso dejan de servir. Lo ya retirado se mantiene. Luego mándale el nuevo por WhatsApp.`) &&
                  act("reissue", `participants/${selected.id}/reissue`)
                }
              />
              <Divider />
              {selected.status === "active" ? (
                <RowButton tone="danger" icon={<X className="h-5 w-5" />} label="Anular casa" onClick={() => confirm(`¿Anular ${houseLabel(selected.name)}? Su link deja de canjear.`) && act("revoke", `participants/${selected.id}/revoke`)} />
              ) : (
                <RowButton icon={<RefreshCw className="h-5 w-5" />} label="Reactivar casa" onClick={() => act("restore", `participants/${selected.id}/restore`)} />
              )}
            </Card>
          </>
        )}
      </Sheet>

      {/* Invitar casa por casa */}
      <Sheet open={sheet === "invite"} onClose={() => setSheet(null)} title="Invitar por WhatsApp">
        {nextInvite ? (
          <>
            <p className="mb-3 px-1 text-[15px] leading-snug text-[#6e6e73]">
              Se abre tu WhatsApp con el chat de cada casa y el mensaje escrito; solo tocas enviar y vuelves aquí para la siguiente. Quedan {toInvite.length}.
            </p>
            <Card className="p-4">
              <div className="flex items-baseline justify-between gap-2">
                <div className="text-[22px] font-bold tracking-tight">{houseLabel(nextInvite.name)}</div>
                <div className="text-[15px] text-[#6e6e73]">{formatPhone(nextInvite.phone)}</div>
              </div>
              <pre className="mt-3 whitespace-pre-wrap rounded-[14px] bg-black/[0.03] p-3 font-sans text-[14px] leading-snug text-[#3a3a3c]">{inviteText(data, nextInvite)}</pre>
              <a
                href={whatsappTo(nextInvite.phone!, inviteText(data, nextInvite))}
                target="_blank"
                rel="noreferrer"
                onClick={() => act("invited", `participants/${nextInvite.id}/invited`)}
                className="mt-4 flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#25d366] text-[17px] font-semibold text-white active:opacity-80"
              >
                <MessageCircle className="h-5 w-5" /> Abrir WhatsApp de {houseLabel(nextInvite.name)}
              </a>
              <Button size="lg" variant="plain" className="mt-1 w-full" onClick={() => setSkipped((s) => new Set(s).add(nextInvite.id))}>
                Saltar esta casa
              </Button>
            </Card>
          </>
        ) : (
          <Card className="p-5 text-center">
            <div className="text-[40px]">🎉</div>
            <div className="mt-2 text-[19px] font-semibold">No quedan casas por invitar</div>
            <p className="mt-1 text-[15px] leading-snug text-[#6e6e73]">
              {withPhone < active.length
                ? `${active.length - withPhone} casa(s) no tienen teléfono: ábrelas en la lista para copiar su link o agregarles uno.`
                : "Para reenviar a una casa, ábrela en la lista."}
            </p>
            {skipped.size > 0 && (
              <Button size="sm" variant="secondary" className="mt-3" onClick={() => setSkipped(new Set())}>
                Ver las {skipped.size} que salté
              </Button>
            )}
          </Card>
        )}
      </Sheet>

      {/* Bienvenida tras crear */}
      <Sheet
        open={sheet === "welcome"}
        onClose={() => {
          setSheet(null);
          params.delete("nuevo");
          setParams(params, { replace: true });
        }}
        title="¡Evento creado! 🎉"
      >
        <Card className="mb-3 p-4">
          <div className="text-[17px] font-semibold">Invita a las casas</div>
          <p className="mt-1 text-[15px] leading-snug text-[#6e6e73]">
            Se abre tu WhatsApp con el chat de cada casa y su link personal escrito. Tú solo tocas enviar.
          </p>
          <Button size="sm" variant="success" className="mt-3" onClick={() => setSheet("invite")}>
            <MessageCircle className="h-4 w-4" /> Empezar a invitar
          </Button>
        </Card>
        <Card className="p-4">
          <div className="text-[17px] font-semibold">Siguientes pasos</div>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-[15px] leading-snug text-[#3a3a3c]">
            <li>Manda a cada casa su link personal por WhatsApp.</li>
            <li>Imprime el afiche con el QR y ponlo en el mesón.</li>
            <li>En el mesón, cada papá abre su link, escanea el QR, elige cuántos retira y muestra la pantalla verde.</li>
            <li>Aquí ves en vivo qué casas retiraron y cuántos quedan.</li>
          </ol>
        </Card>
      </Sheet>

      {/* Mesón */}
      <Sheet open={sheet === "meson"} onClose={() => setSheet(null)} title="Link del mesón">
        <Card className="p-5 text-center">
          {staffKey ? (
            <>
              <QrCode value={staffLink(id, staffKey)} className="mx-auto h-48 w-48" label="QR del link del mesón" />
              <p className="mt-3 text-[15px] leading-snug text-[#6e6e73]">
                Quien entrega escanea este QR con la cámara de su teléfono y queda listo para canjear. Solo puede canjear; no ve
                la lista ni los links de los niños.
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <CopyButton text={staffLink(id, staffKey)} label="Copiar link" />
                <Button variant="secondary" size="sm" loading={busy === "staff"} onClick={rotateStaff}>
                  <RefreshCw className="h-4 w-4" /> Nuevo link
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-[15px] text-[#6e6e73]">Este teléfono no tiene guardado el link del mesón. Genera uno nuevo.</p>
              <Button className="mt-4" loading={busy === "staff"} onClick={rotateStaff}>
                Generar link del mesón
              </Button>
            </>
          )}
        </Card>
      </Sheet>

      {/* Agregar */}
      <Sheet open={sheet === "add"} onClose={() => setSheet(null)} title="Agregar casas">
        <p className="mb-2 px-1 text-[13px] leading-snug text-[#6e6e73]">Una casa por línea: casa, cantidad de niños y teléfono.</p>
        <Card className="p-1">
          <textarea
            rows={8}
            autoFocus
            className="w-full rounded-[20px] bg-transparent px-4 py-3 font-mono text-[15px] placeholder:text-[#c7c7cc] focus:outline-none"
            placeholder={"1B 3 +56 9 1234 5678\n2 4 9 8765 4321"}
            value={addText}
            onChange={(e) => setAddText(e.target.value)}
          />
        </Card>
        {(() => {
          const parsed = parseHouses(addText);
          return (
            <>
              {parsed.houses.length > 0 && (
                <p className="mt-2 px-1 text-[13px] text-[#6e6e73]">
                  {parsed.houses.length} casa(s) · {parsed.houses.reduce((n, h) => n + h.units, 0)} niños
                  {parsed.badPhones.length ? ` · ${parsed.badPhones.length} teléfono(s) no válidos, quedan sin WhatsApp` : ""}
                </p>
              )}
              <Button
                size="lg"
                className="mt-3 w-full"
                loading={busy === "add"}
                disabled={!parsed.houses.length}
                onClick={async () => {
                  await act("add", "participants", { participants: parsed.houses });
                  setAddText("");
                  setSheet(null);
                }}
              >
                Agregar
              </Button>
            </>
          );
        })()}
      </Sheet>
    </Screen>
  );
}

function QuickAction({ icon, label, onClick, to }: { icon: ReactNode; label: string; onClick?: () => void; to?: string }) {
  const cls = "flex flex-col items-start gap-2 rounded-[18px] bg-white p-4 text-left shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition active:scale-[0.98]";
  const inner = (
    <>
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0071e3]/10 text-[#0071e3]">{icon}</span>
      <span className="text-[15px] font-medium">{label}</span>
    </>
  );
  return to ? (
    <Link to={to} className={cls}>
      {inner}
    </Link>
  ) : (
    <button onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}
