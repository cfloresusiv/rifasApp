import { Check, Lock, Sun } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { digitalPayload, QR_WINDOW_MS } from "../../../server/vales/crypto.ts";
import { valesApi, ValesError, type PublicVale } from "@/vales/api";
import { deviceId } from "@/vales/keys";
import { QrCode } from "@/vales/QrCode";
import { EmptyState, Spinner, UsivFooter, cx, dateLabel, timeOf } from "@/vales/ui";

export default function ValePublic() {
  const { token = "" } = useParams();
  const [vale, setVale] = useState<PublicVale | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "locked" | "missing" | "offline">("loading");
  const [payload, setPayload] = useState("");
  const [now, setNow] = useState(Date.now());
  const [celebrate, setCelebrate] = useState<string | null>(null);
  const offset = useRef(0);
  const prevRemaining = useRef<Record<string, number>>({});

  const load = useCallback(async () => {
    const started = Date.now();
    try {
      const v = await valesApi<PublicVale>(`v/${token}`, { device: deviceId() });
      offset.current = Date.parse(v.serverTime) - (started + Date.now()) / 2;
      for (const p of v.products ?? []) {
        const before = prevRemaining.current[p.id];
        if (before !== undefined && p.remaining < before) setCelebrate(`${p.emoji} ¡Disfruta tu ${p.name.toLowerCase()}!`);
        prevRemaining.current[p.id] = p.remaining;
      }
      setVale(v);
      setStatus("ok");
    } catch (e) {
      if (e instanceof ValesError && e.status === 423) {
        setVale(e.data as PublicVale);
        setStatus("locked");
      } else if (e instanceof ValesError && e.status === 404) setStatus("missing");
      else setStatus((s) => (s === "ok" ? s : "offline"));
    }
  }, [token]);

  useEffect(() => {
    load();
    const t = window.setInterval(() => document.visibilityState === "visible" && load(), 4000);
    return () => window.clearInterval(t);
  }, [load]);

  // Reloj vivo: el QR se regenera en cada ventana de 15 s.
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);
  const serverNow = now + offset.current;
  const windowIndex = Math.floor(serverNow / QR_WINDOW_MS);
  useEffect(() => {
    if (!vale?.qrKey || !vale.participantId) return;
    let alive = true;
    digitalPayload(vale.qrKey, vale.participantId, windowIndex * QR_WINDOW_MS).then((p) => alive && setPayload(p));
    return () => {
      alive = false;
    };
  }, [vale?.qrKey, vale?.participantId, windowIndex]);

  // Mantiene la pantalla encendida mientras el vale está abierto.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => undefined);
    return () => {
      lock?.release().catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    if (!celebrate) return;
    const t = window.setTimeout(() => setCelebrate(null), 4000);
    return () => window.clearTimeout(t);
  }, [celebrate]);

  if (status === "loading") return <div className="vales min-h-screen bg-[#f5f5f7]"><Spinner label="Abriendo tu vale…" /></div>;
  if (status === "missing")
    return (
      <div className="vales min-h-screen bg-[#f5f5f7]">
        <EmptyState icon="🎟️" title="Este vale no existe" body="Puede que el organizador lo haya reemplazado por uno nuevo. Pídele el link actualizado." />
      </div>
    );
  if (status === "offline" || !vale)
    return (
      <div className="vales min-h-screen bg-[#f5f5f7]">
        <EmptyState icon="📶" title="Sin conexión" body="El vale necesita internet para mostrar su código. Revisa tu señal." />
      </div>
    );
  if (status === "locked")
    return (
      <div className="vales min-h-screen bg-[#f5f5f7]">
        <EmptyState
          icon={<Lock className="mx-auto h-12 w-12 text-[#86868b]" />}
          title="Este vale está abierto en otro teléfono"
          body={`El vale de ${vale.participant.name} solo funciona en el primer teléfono donde se abrió. Si cambiaste de celular, pídele al organizador que lo libere.`}
        />
      </div>
    );

  const products = vale.products ?? [];
  const allUsed = products.length > 0 && products.every((p) => p.remaining === 0);
  const revoked = vale.status === "revoked";
  const closed = vale.event.status !== "active";
  const secondsLeft = Math.ceil((QR_WINDOW_MS - (serverNow % QR_WINDOW_MS)) / 1000);
  const progress = (serverNow % QR_WINDOW_MS) / QR_WINDOW_MS;
  const clock = new Date(serverNow).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

  return (
    <div className="vales min-h-screen bg-[#f5f5f7] px-4 pb-10 pt-[max(env(safe-area-inset-top),20px)] text-[#1d1d1f]">
      <div className="mx-auto max-w-sm">
        {/* Pase, estilo billetera */}
        <div className="overflow-hidden rounded-[28px] bg-white shadow-[0_20px_50px_-20px_rgba(0,0,0,0.25)]">
          <div className="vales-live relative overflow-hidden bg-gradient-to-br from-[#ff9f0a] via-[#ff375f] to-[#bf5af2] px-6 pb-6 pt-5 text-white">
            <div className="flex items-center justify-between text-[12px] font-semibold uppercase tracking-wide text-white/85">
              <span className="truncate">{vale.event.orgName ?? "Vale"}</span>
              <span className="tabular-nums">{dateLabel(vale.event.eventDate)}</span>
            </div>
            <div className="mt-2 text-[15px] font-medium text-white/90">{vale.event.name}</div>
            <div className="mt-4 text-balance text-[34px] font-bold leading-[1.05] tracking-tight">{vale.participant.name}</div>
            {vale.participant.group && <div className="mt-1 text-[15px] text-white/85">{vale.participant.group}</div>}
          </div>

          <div className="relative px-6 pb-6 pt-6">
            <div className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-[#f5f5f7]" />
            <div className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-[#f5f5f7]" />

            {revoked || closed || allUsed ? (
              <div className="flex flex-col items-center py-8 text-center">
                <div className={cx("flex h-20 w-20 items-center justify-center rounded-full text-4xl", allUsed ? "bg-[#34c759]/15" : "bg-black/5")}>
                  {allUsed ? <Check className="h-10 w-10 text-[#34c759]" strokeWidth={2.5} /> : "⏸️"}
                </div>
                <div className="mt-4 text-[22px] font-semibold tracking-tight">
                  {allUsed ? "Vale canjeado" : revoked ? "Vale anulado" : "Evento cerrado"}
                </div>
                <div className="mt-1 text-[15px] text-[#6e6e73]">
                  {allUsed ? "¡Que lo disfrutes! 🎄" : "Habla con el organizador si crees que es un error."}
                </div>
              </div>
            ) : (
              <>
                <div className="relative mx-auto aspect-square w-full max-w-[260px]">
                  {payload ? <QrCode value={payload} className="h-full w-full" label="Código QR del vale" /> : <div className="h-full w-full animate-pulse rounded-2xl bg-black/5" />}
                </div>
                <div className="mt-4 flex items-center justify-center gap-3">
                  <svg width="22" height="22" viewBox="0 0 22 22" className="-rotate-90">
                    <circle cx="11" cy="11" r="9" fill="none" stroke="#0071e3" strokeOpacity="0.15" strokeWidth="3" />
                    <circle cx="11" cy="11" r="9" fill="none" stroke="#0071e3" strokeWidth="3" strokeLinecap="round" strokeDasharray={56.5} strokeDashoffset={56.5 * progress} />
                  </svg>
                  <div className="font-mono text-[17px] font-semibold tabular-nums tracking-wide">{clock}</div>
                  <div className="text-[13px] text-[#86868b]">nuevo código en {secondsLeft}s</div>
                </div>
                <p className="mt-3 text-center text-[13px] leading-snug text-[#6e6e73]">
                  Muestra esta pantalla en el mesón. El código cambia solo; una captura de pantalla no sirve.
                </p>
              </>
            )}

            <div className="mt-5 divide-y divide-black/[0.08] rounded-[18px] bg-[#f5f5f7]">
              {products.map((p) => (
                <div key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="text-2xl">{p.emoji}</span>
                  <div className="flex-1">
                    <div className="text-[17px]">{p.name}{p.qty > 1 ? ` ×${p.qty}` : ""}</div>
                    <div className="text-[13px] text-[#6e6e73]">
                      {p.remaining === 0 ? `Canjeado ${timeOf(p.lastAt)}` : p.used > 0 ? `Quedan ${p.remaining} · último ${timeOf(p.lastAt)}` : "Disponible"}
                    </div>
                  </div>
                  {p.remaining === 0 ? <Check className="h-5 w-5 text-[#34c759]" strokeWidth={2.5} /> : <span className="h-2.5 w-2.5 rounded-full bg-[#0071e3]" />}
                </div>
              ))}
            </div>
          </div>
        </div>

        {!allUsed && !revoked && !closed && (
          <div className="mt-4 flex items-center justify-center gap-2 text-[13px] text-[#86868b]">
            <Sun className="h-4 w-4" /> Sube el brillo para escanear más rápido
          </div>
        )}
        <p className="mt-6 text-center text-[12px] text-[#aeaeb2]">Vale personal e intransferible</p>
        <UsivFooter />
      </div>

      {celebrate && (
        <div className="vales-pop fixed inset-x-4 bottom-8 z-50 mx-auto max-w-sm rounded-[22px] bg-[#1d1d1f]/90 px-5 py-4 text-center text-[17px] font-semibold text-white shadow-2xl backdrop-blur-xl">
          {celebrate}
        </div>
      )}
    </div>
  );
}
