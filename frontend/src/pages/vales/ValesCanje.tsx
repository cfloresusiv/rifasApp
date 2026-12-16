// Autoservicio de las familias: escanean el QR del afiche, eligen a su hijo y muestran la pantalla verde.
import { ChevronRight, Search, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { valesApi, ValesError, type ClaimResponse, type SelfInfo } from "@/vales/api";
import { feedbackNo, feedbackOk, primeAudio } from "@/vales/feedback";
import { deviceId } from "@/vales/keys";
import { Button, Card, Divider, EmptyState, Screen, Spinner, UsivFooter, cx, timeOf } from "@/vales/ui";

/** Minutos que la pantalla verde se mantiene viva después de canjear. */
const LIVE_MS = 3 * 60_000;

type Shown = ClaimResponse & { shownAt: number };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const lastKey = (code: string) => `vales:canje:${code}`;

export default function ValesCanje() {
  const { code = "" } = useParams();
  const [info, setInfo] = useState<SelfInfo | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "offline">("loading");
  const [productId, setProductId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<SelfInfo["participants"][number] | null>(null);
  const [sending, setSending] = useState(false);
  const [shown, setShown] = useState<Shown | null>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(lastKey(code)) ?? "null") as Shown | null;
      return saved && saved.result === "ok" ? saved : null;
    } catch {
      return null;
    }
  });
  const offset = useRef(0);

  const load = useCallback(async () => {
    const started = Date.now();
    try {
      const data = await valesApi<SelfInfo>(`c/${code}`, { device: deviceId() });
      offset.current = Date.parse(data.serverTime) - (started + Date.now()) / 2;
      setInfo(data);
      setState("ok");
    } catch (e) {
      if (e instanceof ValesError && e.status === 404) setState("missing");
      else setState((s) => (s === "ok" ? s : "offline"));
    }
  }, [code]);

  useEffect(() => {
    load();
  }, [load]);

  const product = useMemo(() => {
    if (!info) return null;
    return info.products.find((p) => p.id === productId) ?? info.products[0] ?? null;
  }, [info, productId]);

  const myIds = useMemo(() => new Set(info?.mine.map((m) => m.participantId) ?? []), [info]);
  const myKids = useMemo(() => info?.participants.filter((p) => myIds.has(p.id)) ?? [], [info, myIds]);
  const perDevice = info?.perDevice ?? 4;
  const atLimit = myKids.length >= perDevice;

  const list = useMemo(() => {
    if (!info) return [];
    const q = norm(query.trim());
    return info.participants.filter((p) => !myIds.has(p.id) && (!q || norm(p.name).includes(q)));
  }, [info, query, myIds]);

  async function claim() {
    if (!picked || !product) return;
    primeAudio();
    setSending(true);
    try {
      const r = await valesApi<ClaimResponse>(`c/${code}/claim`, {
        device: deviceId(),
        body: { participantId: picked.id, productId: product.id },
      });
      offset.current = Date.parse(r.serverTime) - Date.now();
      const next = { ...r, shownAt: Date.now() };
      if (r.result === "ok") {
        feedbackOk();
        localStorage.setItem(lastKey(code), JSON.stringify(next));
      } else feedbackNo();
      setShown(next);
      setPicked(null);
      load();
    } catch (e) {
      feedbackNo();
      setShown({
        result: "invalid",
        serverTime: new Date().toISOString(),
        shownAt: Date.now(),
        lastAt: e instanceof ValesError ? e.message : null,
      });
      setPicked(null);
    } finally {
      setSending(false);
    }
  }

  if (shown) {
    return (
      <ResultScreen
        r={shown}
        offset={offset.current}
        onClose={() => setShown(null)}
        eventName={info?.event.name ?? ""}
      />
    );
  }

  if (state === "loading") return <Screen><Spinner label="Abriendo…" /></Screen>;
  if (state === "missing")
    return (
      <Screen>
        <EmptyState icon="🤔" title="Este QR no es de ningún evento" body="Revisa que estés escaneando el afiche correcto." />
      </Screen>
    );
  if (state === "offline" || !info || !product)
    return (
      <Screen>
        <EmptyState
          icon="📶"
          title="Sin conexión"
          body="No pudimos abrir el evento. Revisa tu internet."
          action={<Button onClick={load}>Reintentar</Button>}
        />
      </Screen>
    );

  const closed = info.event.status !== "active";
  const stat = info.stats.products.find((p) => p.id === product.id);

  return (
    <Screen>
      <main className="mx-auto max-w-md px-4 pb-6 pt-[max(env(safe-area-inset-top),24px)]">
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[20px] bg-gradient-to-br from-[#ff9f0a] via-[#ff375f] to-[#bf5af2] text-[34px] shadow-lg shadow-[#ff375f]/20">
            {product.emoji}
          </div>
          {info.event.orgName && <div className="mt-4 text-[13px] font-semibold uppercase tracking-wide text-[#6e6e73]">{info.event.orgName}</div>}
          <h1 className="mt-1 text-balance text-[28px] font-bold leading-tight tracking-tight">{info.event.name}</h1>
          {stat && (
            <p className="mt-1 text-[15px] text-[#6e6e73]">
              Quedan {stat.remaining} de {stat.total} · {product.qty > 1 ? `${product.qty} por niño` : "1 por niño"}
            </p>
          )}
        </div>

        {info.products.length > 1 && (
          <div className="mt-5 flex justify-center gap-2">
            {info.products.map((p) => (
              <button
                key={p.id}
                onClick={() => setProductId(p.id)}
                className={cx(
                  "rounded-full px-4 py-2 text-[15px] font-medium transition",
                  p.id === product.id ? "bg-[#1d1d1f] text-white" : "bg-white text-[#1d1d1f] shadow-[0_1px_3px_rgba(0,0,0,0.06)]",
                )}
              >
                {p.emoji} {p.name}
              </button>
            ))}
          </div>
        )}

        {closed ? (
          <Card className="mt-6 p-6 text-center">
            <div className="text-[19px] font-semibold">La entrega está cerrada</div>
            <p className="mt-1 text-[15px] text-[#6e6e73]">Si crees que es un error, habla con el mesón.</p>
          </Card>
        ) : (
          <>
            {myKids.length > 0 && (
              <>
                <div className="mb-2 ml-4 mt-7 text-[13px] uppercase tracking-wide text-[#6e6e73]">Ya canjeaste desde este teléfono</div>
                <Card className="overflow-hidden">
                  {myKids.map((p, i) => (
                    <div key={p.id}>
                      {i > 0 && <Divider />}
                      <ChildRow p={p} productId={product.id} qty={product.qty} onPick={setPicked} highlight />
                    </div>
                  ))}
                </Card>
              </>
            )}
            {atLimit ? (
              <p className="mx-4 mt-3 text-[13px] leading-snug text-[#86868b]">
                Este teléfono ya canjeó por {perDevice} niños, el máximo. Si te falta alguien, pide ayuda en el mesón.
              </p>
            ) : (
              <>
            <div className="mb-2 ml-4 mt-7 text-[13px] uppercase tracking-wide text-[#6e6e73]">
              {myKids.length > 0 ? "¿Tienes otro hijo o hija en el curso?" : "¿Para quién es?"}
            </div>
            <div className="sticky top-2 z-10 mb-2 flex items-center gap-2 rounded-[12px] bg-[#767680]/[0.12] px-3 py-2 backdrop-blur-xl">
              <Search className="h-4 w-4 text-[#86868b]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Busca el nombre de tu hijo o hija"
                className="w-full bg-transparent text-[17px] placeholder:text-[#86868b] focus:outline-none"
                autoComplete="off"
                enterKeyHint="search"
              />
              {query && (
                <button onClick={() => setQuery("")} aria-label="Borrar">
                  <X className="h-4 w-4 text-[#86868b]" />
                </button>
              )}
            </div>
            <Card className="overflow-hidden">
              {list.length === 0 && <div className="px-4 py-6 text-center text-[15px] text-[#6e6e73]">No encontramos ese nombre.</div>}
              {list.map((p, i) => (
                <div key={p.id}>
                  {i > 0 && <Divider />}
                  <ChildRow p={p} productId={product.id} qty={product.qty} onPick={setPicked} />
                </div>
              ))}
            </Card>
              </>
            )}
          </>
        )}
      </main>

      {picked && (
        <ConfirmSheet
          name={picked.name}
          product={`${product.emoji} ${product.name}`}
          loading={sending}
          onCancel={() => setPicked(null)}
          onConfirm={claim}
        />
      )}
    </Screen>
  );
}

function ChildRow({
  p,
  productId,
  qty,
  onPick,
  highlight,
}: {
  p: SelfInfo["participants"][number];
  productId: string;
  qty: number;
  onPick: (p: SelfInfo["participants"][number]) => void;
  highlight?: boolean;
}) {
  const used = p.used[productId] ?? 0;
  const done = used >= qty;
  return (
    <button
      disabled={done}
      onClick={() => onPick(p)}
      className={cx(
        "flex w-full items-center gap-3 px-4 py-3.5 text-left transition active:bg-black/[0.04] disabled:active:bg-transparent",
        highlight && "rounded-[22px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]",
      )}
    >
      <span
        className={cx(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[15px] font-semibold",
          done ? "bg-[#e8e8ed] text-[#aeaeb2]" : "bg-[#0071e3]/10 text-[#0071e3]",
        )}
      >
        {p.name.trim().charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx("block truncate text-[17px]", done && "text-[#aeaeb2]")}>{p.name}</span>
        {done ? (
          <span className="text-[13px] text-[#aeaeb2]">Ya recibió</span>
        ) : qty > 1 ? (
          <span className="text-[13px] text-[#6e6e73]">{qty - used} de {qty} disponibles</span>
        ) : null}
      </span>
      {!done && <ChevronRight className="h-5 w-5 text-[#c7c7cc]" />}
    </button>
  );
}

function ConfirmSheet({
  name,
  product,
  loading,
  onCancel,
  onConfirm,
}: {
  name: string;
  product: string;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="vales fixed inset-0 z-50 flex items-end justify-center bg-black/30 backdrop-blur-[2px]" onClick={onCancel}>
      <div
        className="vales-pop w-full max-w-md rounded-t-[28px] bg-white px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-[15px] text-[#6e6e73]">Vas a canjear</div>
        <div className="mt-1 text-[28px] font-bold leading-tight tracking-tight">{product}</div>
        <div className="mt-1 text-[19px]">
          para <span className="font-semibold">{name}</span>
        </div>
        <p className="mx-auto mt-3 max-w-xs text-[13px] leading-snug text-[#86868b]">
          Se descuenta al tiro y no se puede repetir. Hazlo justo antes de recibir.
        </p>
        <Button size="lg" variant="success" className="mt-5 w-full" loading={loading} onClick={onConfirm}>
          Sí, canjear ahora
        </Button>
        <Button size="lg" variant="plain" className="mt-1 w-full" onClick={onCancel} disabled={loading}>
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

function ResultScreen({ r, offset, onClose, eventName }: { r: Shown; offset: number; onClose: () => void; eventName: string }) {
  const now = useClock(offset);
  const first = r.participant?.name.split(" ")[0] ?? "";
  const productName = r.product ? `${r.product.emoji} ${r.product.name}` : "";

  if (r.result === "ok") {
    const at = Date.parse(r.at ?? r.serverTime);
    const age = Math.max(0, now - at);
    const live = age < LIVE_MS;
    if (!live) {
      return (
        <Screen>
          <EmptyState
            icon={r.product?.emoji ?? "✅"}
            title={`${r.participant?.name ?? ""} ya recibió`}
            body={`${productName} entregado a las ${timeOf(r.at)}. Esta pantalla ya no sirve para recibir otra vez.`}
            action={<Button onClick={onClose}>Listo</Button>}
          />
        </Screen>
      );
    }
    const clock = new Date(now).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    return (
      <div className="vales vales-ok fixed inset-0 z-50 flex flex-col overflow-hidden text-white">
        <div className="vales-ok-orb" />
        <div className="relative flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="vales-bounce text-[96px] leading-none drop-shadow-lg">{r.product?.emoji}</div>
          <div className="mt-4 text-[19px] font-semibold uppercase tracking-[0.2em] text-white/85">Entregar</div>
          <div className="mt-1 text-balance text-[44px] font-extrabold leading-[1.05] tracking-tight">{r.participant?.name}</div>
          <div className="mt-2 text-[22px] font-medium">{productName}</div>
          <div className="mt-8 rounded-full bg-white/20 px-5 py-2 font-mono text-[34px] font-bold tabular-nums tracking-tight backdrop-blur">
            {clock}
          </div>
          <div className="mt-2 text-[15px] text-white/85">
            Canjeado hace {Math.floor(age / 1000)} s{eventName ? ` · ${eventName}` : ""}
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

  const red = r.result === "already" || r.result === "revoked";
  const title =
    r.result === "already"
      ? `${first} ya recibió ${r.product ? r.product.name.toLowerCase() : ""}`.trim()
      : r.result === "device_limit"
        ? "Este teléfono llegó al máximo"
        : r.result === "closed"
          ? "La entrega está cerrada"
          : r.result === "revoked"
            ? "Este nombre está desactivado"
            : "No se pudo canjear";
  const body =
    r.result === "already"
      ? `Se canjeó a las ${timeOf(r.lastAt)}. No entregar otra vez.`
      : r.result === "device_limit"
        ? `Cada teléfono canjea hasta por ${r.limit ?? 4} niños. Si te falta alguien, pide ayuda en el mesón.`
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
