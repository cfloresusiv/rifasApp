// Link personal de cada casa (llega por WhatsApp). En el mesón el papá escanea el QR del afiche,
// elige cuántos retira y muestra la pantalla verde. Solo funciona en el teléfono que lo abrió primero.
import { Camera, Lock, ScanLine, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { valesApi, ValesError, type ClaimResponse, type HouseInfo } from "@/vales/api";
import { feedbackNo, feedbackOk, primeAudio } from "@/vales/feedback";
import { houseKey, houseLabel } from "@/vales/houses";
import { deviceId } from "@/vales/keys";
import { useQrScanner } from "@/vales/useQrScanner";
import { Button, Card, EmptyState, Screen, Segmented, Spinner, Stepper, UsivFooter, cx, timeOf } from "@/vales/ui";

/** Minutos que la pantalla verde se mantiene viva después de canjear. */
const LIVE_MS = 3 * 60_000;

type Shown = ClaimResponse & { shownAt: number };

const lastKey = (token: string) => `vales:casa:last:${token}`;

/** Acepta el link del afiche (…/c/CODIGO) o el código solo. */
function codeFrom(value: string): string | null {
  const v = value.trim();
  const m = /\/c\/([0-9A-Za-z]+)/.exec(v);
  if (m) return m[1];
  return /^[0-9A-Za-z]{4,40}$/.test(v) ? v : null;
}

export default function ValesCasa() {
  const { token = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const [info, setInfo] = useState<HouseInfo | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "locked" | "offline">("loading");
  const [productId, setProductId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [code, setCode] = useState<string | null>(() => params.get("c"));
  const [count, setCount] = useState(1);
  const [sending, setSending] = useState(false);
  const [shown, setShown] = useState<Shown | null>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(lastKey(token)) ?? "null") as Shown | null;
      return saved && saved.result === "ok" && Date.now() - saved.shownAt < LIVE_MS ? saved : null;
    } catch {
      return null;
    }
  });
  const offset = useRef(0);

  const load = useCallback(async () => {
    const started = Date.now();
    try {
      const data = await valesApi<HouseInfo>(`h/${token}`, { device: deviceId() });
      offset.current = Date.parse(data.serverTime) - (started + Date.now()) / 2;
      setInfo(data);
      setState("ok");
      localStorage.setItem(houseKey(data.event.id), token);
    } catch (e) {
      if (e instanceof ValesError && e.status === 423) {
        setInfo(e.data as HouseInfo);
        setState("locked");
      } else if (e instanceof ValesError && e.status === 404) setState("missing");
      else setState((s) => (s === "ok" ? s : "offline"));
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const products = useMemo(() => info?.products ?? [], [info]);
  const product = products.find((p) => p.id === productId) ?? products.find((p) => p.remaining > 0) ?? products[0] ?? null;
  const remaining = product?.remaining ?? 0;

  // Al tener el QR del mesón, proponemos retirar todo lo que queda.
  useEffect(() => {
    if (code) setCount(Math.max(1, remaining));
  }, [code, remaining]);

  const onScan = useCallback((value: string) => {
    const c = codeFrom(value);
    if (!c) return;
    setScanning(false);
    setCode(c);
  }, []);

  async function claim() {
    if (!product || !code) return;
    primeAudio();
    setSending(true);
    try {
      const r = await valesApi<ClaimResponse>(`h/${token}/claim`, {
        device: deviceId(),
        body: { code, productId: product.id, count },
      });
      offset.current = Date.parse(r.serverTime) - Date.now();
      const next = { ...r, shownAt: Date.now() };
      if (r.result === "ok") {
        feedbackOk();
        localStorage.setItem(lastKey(token), JSON.stringify(next));
      } else feedbackNo();
      setShown(next);
    } catch (e) {
      feedbackNo();
      setShown({ result: "invalid", serverTime: new Date().toISOString(), shownAt: Date.now(), lastAt: e instanceof ValesError ? e.message : null });
    } finally {
      setSending(false);
      setCode(null);
      if (params.has("c")) {
        params.delete("c");
        setParams(params, { replace: true });
      }
      load();
    }
  }

  const name = info ? houseLabel(info.house.name) : "";

  if (shown) return <ResultScreen r={shown} house={name} offset={offset.current} eventName={info?.event.name ?? ""} onClose={() => setShown(null)} />;

  if (state === "loading") return <Screen><Spinner label="Abriendo…" /></Screen>;
  if (state === "missing")
    return (
      <Screen>
        <EmptyState icon="🤔" title="Este link ya no sirve" body="Puede que el organizador haya generado uno nuevo. Pídeselo por WhatsApp." />
      </Screen>
    );
  if (state === "locked")
    return (
      <Screen>
        <EmptyState
          icon={<Lock className="mx-auto h-12 w-12 text-[#86868b]" />}
          title="Este link se abrió en otro teléfono"
          body={`El link de ${name || "esta casa"} solo funciona en el primer teléfono que lo abrió. Si cambiaste de celular, pídele al organizador que lo libere.`}
        />
      </Screen>
    );
  if (state === "offline" || !info || !product)
    return (
      <Screen>
        <EmptyState icon="📶" title="Sin conexión" body="No pudimos abrir tu link. Revisa tu internet." action={<Button onClick={load}>Reintentar</Button>} />
      </Screen>
    );

  if (scanning) return <Scanner onCode={onScan} onCancel={() => setScanning(false)} />;

  const closed = info.event.status !== "active";
  const revoked = info.house.status !== "active";
  const allDone = products.every((p) => p.remaining === 0);

  return (
    <Screen>
      <main className="mx-auto max-w-md px-4 pb-6 pt-[max(env(safe-area-inset-top),24px)]">
        <div className="text-center">
          <div className="text-[13px] font-semibold uppercase tracking-wide text-[#6e6e73]">{info.event.name}</div>
          <h1 className="mt-1 text-[40px] font-bold leading-[1.05] tracking-tight">{name}</h1>
          <p className="mt-1 text-[17px] text-[#6e6e73]">
            {info.house.units === 1 ? "1 niño invitado" : `${info.house.units} niños invitados`}
          </p>
        </div>

        {products.length > 1 && (
          <div className="mt-5">
            <Segmented value={product.id} onChange={setProductId} options={products.map((p) => ({ value: p.id, label: `${p.emoji} ${p.name}` }))} />
          </div>
        )}

        <Card className="mt-5 p-6 text-center">
          <div className="text-[64px] leading-none">{product.emoji}</div>
          <div className="mt-3 text-[56px] font-extrabold leading-none tracking-tight tabular-nums">{remaining}</div>
          <div className="mt-1 text-[17px] text-[#6e6e73]">
            {remaining === 1 ? `${product.name.toLowerCase()} por retirar` : `${product.name.toLowerCase()}s por retirar`} de {product.qty}
          </div>
          {product.used > 0 && product.lastAt && (
            <div className="mt-2 text-[13px] text-[#86868b]">Último retiro a las {timeOf(product.lastAt)}</div>
          )}
        </Card>

        {closed ? (
          <p className="mt-6 text-center text-[17px] text-[#6e6e73]">La entrega está cerrada por ahora.</p>
        ) : revoked ? (
          <p className="mt-6 text-center text-[17px] text-[#6e6e73]">Este link está desactivado. Habla con el organizador.</p>
        ) : remaining === 0 ? (
          <p className="mt-6 text-center text-[17px] text-[#6e6e73]">
            {allDone ? "Ya retiraron todo. ¡Que lo disfruten! 🎉" : "Ya retiraron este. Elige otro arriba."}
          </p>
        ) : (
          <>
            <Button
              size="lg"
              className="mt-6 w-full"
              onClick={() => {
                primeAudio();
                setScanning(true);
              }}
            >
              <ScanLine className="h-5 w-5" /> Escanear QR del mesón
            </Button>
            <p className="mx-auto mt-3 max-w-xs text-center text-[13px] leading-snug text-[#86868b]">
              Hazlo frente al mesón, justo antes de recibir. Guarda este link: es solo de tu casa.
            </p>
          </>
        )}
      </main>

      {code && remaining > 0 && !closed && !revoked && (
        <div className="vales fixed inset-0 z-40 flex items-end justify-center bg-black/30 backdrop-blur-[2px]" onClick={() => setCode(null)}>
          <div
            className="vales-pop w-full max-w-md rounded-t-[28px] bg-white px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-[15px] text-[#6e6e73]">¿Cuántos retiras ahora?</div>
            <div className="mt-4 flex justify-center">
              <Stepper label="Cantidad" value={count} min={1} max={remaining} onChange={setCount} />
            </div>
            <div className="mt-3 text-[28px] font-bold tracking-tight">
              {count} {product.emoji} {count === 1 ? product.name.toLowerCase() : `${product.name.toLowerCase()}s`}
            </div>
            <p className="mx-auto mt-2 max-w-xs text-[13px] leading-snug text-[#86868b]">
              {count < remaining ? `Te quedarán ${remaining - count} para después.` : "Retiras todo lo de tu casa."} Se descuenta al tiro.
            </p>
            <Button size="lg" variant="success" className="mt-5 w-full" loading={sending} onClick={claim}>
              Canjear {count}
            </Button>
            <Button size="lg" variant="plain" className="mt-1 w-full" onClick={() => setCode(null)} disabled={sending}>
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </Screen>
  );
}

function Scanner({ onCode, onCancel }: { onCode: (v: string) => void; onCancel: () => void }) {
  const { videoRef, state } = useQrScanner(true, onCode);
  return (
    <div className="vales fixed inset-0 z-50 flex flex-col bg-black text-white">
      <div className="relative flex-1 overflow-hidden">
        <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full object-cover" />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="relative h-[68vw] max-h-80 w-[68vw] max-w-80">
            {["left-0 top-0 border-l-4 border-t-4 rounded-tl-3xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-3xl", "left-0 bottom-0 border-l-4 border-b-4 rounded-bl-3xl", "right-0 bottom-0 border-r-4 border-b-4 rounded-br-3xl"].map((c) => (
              <div key={c} className={cx("absolute h-12 w-12 border-white", c)} />
            ))}
            <div className="vales-scanline absolute inset-x-4 h-0.5 rounded-full bg-white/80 shadow-[0_0_12px_rgba(255,255,255,0.9)]" />
          </div>
        </div>
        <div className="absolute inset-x-0 top-[max(env(safe-area-inset-top),20px)] text-center text-[17px] font-semibold">Apunta al QR del mesón</div>
        {(state === "denied" || state === "unavailable") && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 px-8 text-center">
            <Camera className="h-12 w-12 text-white/60" />
            <p className="text-[17px] leading-snug">
              {state === "denied"
                ? "Permite la cámara para este sitio en los ajustes del navegador."
                : "No pudimos abrir la cámara. Escanea el afiche con la cámara del teléfono: te traerá de vuelta aquí."}
            </p>
          </div>
        )}
      </div>
      <div className="px-6 pb-[max(env(safe-area-inset-bottom),16px)] pt-4">
        <Button size="lg" variant="onColor" className="w-full text-[#1d1d1f]" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function useClock(offset: number) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now() + offset), 250);
    return () => window.clearInterval(t);
  }, [offset]);
  return now;
}

function ResultScreen({ r, house, offset, onClose, eventName }: { r: Shown; house: string; offset: number; onClose: () => void; eventName: string }) {
  const now = useClock(offset);
  const n = r.count ?? 1;
  const productName = r.product ? `${n} ${r.product.emoji} ${n === 1 ? r.product.name : `${r.product.name}s`}` : "";

  if (r.result === "ok") {
    const at = Date.parse(r.at ?? r.serverTime);
    const age = Math.max(0, now - at);
    if (age >= LIVE_MS) {
      return (
        <Screen>
          <EmptyState
            icon={r.product?.emoji ?? "✅"}
            title={`${house} ya retiró`}
            body={`${productName} entregado a las ${timeOf(r.at)}. Esta pantalla ya no sirve para recibir otra vez.`}
            action={<Button onClick={onClose}>Listo</Button>}
          />
        </Screen>
      );
    }
    const clock = new Date(now).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
    return (
      <div className="vales vales-ok fixed inset-0 z-50 flex flex-col overflow-hidden text-white">
        <div className="vales-ok-orb" />
        <div className="relative flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="vales-bounce text-[96px] leading-none drop-shadow-lg">{r.product?.emoji}</div>
          <div className="mt-4 text-[19px] font-semibold uppercase tracking-[0.2em] text-white/85">Entregar</div>
          <div className="mt-1 text-balance text-[48px] font-extrabold leading-[1.05] tracking-tight">{productName}</div>
          <div className="mt-2 text-[24px] font-semibold">{house}</div>
          <div className="mt-8 rounded-full bg-white/20 px-5 py-2 font-mono text-[34px] font-bold tabular-nums tracking-tight backdrop-blur">{clock}</div>
          <div className="mt-2 text-[15px] text-white/85">
            Canjeado hace {Math.floor(age / 1000)} s{eventName ? ` · ${eventName}` : ""}
            {typeof r.remaining === "number" ? ` · quedan ${r.remaining}` : ""}
          </div>
          <p className="mt-8 max-w-xs text-[17px] font-medium leading-snug">Muéstrale esta pantalla a quien entrega.</p>
        </div>
        <div className="relative px-6 pb-[max(env(safe-area-inset-bottom),16px)]">
          <Button size="lg" variant="onColor" className="w-full text-[#1f7a35]" onClick={onClose}>
            Listo
          </Button>
          <UsivFooter dark className="pb-0 pt-3" />
        </div>
      </div>
    );
  }

  const red = r.result === "already" || r.result === "revoked" || r.result === "locked";
  const title =
    r.result === "already"
      ? `${house} ya retiró todo`
      : r.result === "wrong_qr"
        ? "Ese no es el QR del mesón"
        : r.result === "locked"
          ? "Este link es de otro teléfono"
          : r.result === "closed"
            ? "La entrega está cerrada"
            : r.result === "revoked"
              ? "Este link está desactivado"
              : "No se pudo canjear";
  const body =
    r.result === "already"
      ? `Su último retiro fue a las ${timeOf(r.lastAt)}. No entregar otra vez.`
      : r.result === "wrong_qr"
        ? "Escanea el QR del afiche que está en el mesón de este evento."
        : r.result === "locked"
          ? "Solo funciona en el teléfono que lo abrió primero. Pídele al organizador que lo libere."
          : r.result === "closed"
            ? "El organizador cerró la entrega."
            : r.result === "revoked"
              ? "Habla con el organizador."
              : (r.lastAt ?? "Intenta de nuevo.");
  return (
    <div className={cx("vales vales-pop fixed inset-0 z-50 flex flex-col text-white", red ? "bg-[#ff3b30]" : "bg-[#ff9f0a]")}>
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="flex h-24 w-24 items-center justify-center rounded-full bg-white/20">
          <X className="h-14 w-14" strokeWidth={3} />
        </div>
        <div className="mt-6 text-balance text-[34px] font-extrabold leading-tight tracking-tight">{title}</div>
        <p className="mt-3 max-w-sm text-[19px] leading-snug text-white/90">{body}</p>
      </div>
      <div className="px-6 pb-[max(env(safe-area-inset-bottom),16px)]">
        <Button size="lg" variant="onColor" className="w-full text-[#1d1d1f]" onClick={onClose}>
          Volver
        </Button>
        <UsivFooter dark className="pb-0 pt-3" />
      </div>
    </div>
  );
}
