import { Camera, CheckCircle2, Clock, Keyboard, Lock, ScanLine, Search, Undo2, Users, XCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { valesApi, ValesError, type RedeemResponse, type StaffOverview } from "@/vales/api";
import { feedbackNo, feedbackOk, primeAudio } from "@/vales/feedback";
import { takeKey } from "@/vales/keys";
import { useQrScanner } from "@/vales/useQrScanner";
import { Button, Card, EmptyState, Segmented, Spinner, cx, timeOf } from "@/vales/ui";

type Mode = "scan" | "code" | "name";

const MESSAGES: Record<RedeemResponse["result"], { title: string; body: string }> = {
  ok: { title: "Entregar", body: "" },
  already: { title: "Ya canjeado", body: "Este vale ya se usó. No entregues." },
  expired: { title: "QR vencido", body: "Parece una captura de pantalla. Pide que abra el vale en su teléfono." },
  invalid: { title: "Vale no válido", body: "Este código no existe o fue reemplazado." },
  revoked: { title: "Vale anulado", body: "El organizador anuló este vale." },
  wrong_event: { title: "Otro evento", body: "Este vale es de otro evento." },
  closed: { title: "Evento cerrado", body: "El organizador cerró el evento." },
  unknown_product: { title: "Producto no válido", body: "Vuelve a elegir qué estás entregando." },
};

export default function ValesMeson() {
  const { id = "" } = useParams();
  const [keys] = useState(() => {
    const staff = takeKey("staff", id);
    const admin = localStorage.getItem(`vales:admin:${id}`);
    return { staff, admin };
  });
  const auth = keys.staff ? { staffKey: keys.staff } : { adminKey: keys.admin };
  const [info, setInfo] = useState<StaffOverview | null>(null);
  const [error, setError] = useState<ValesError | null>(null);
  const [productId, setProductId] = useState<string>(() => localStorage.getItem(`vales:product:${id}`) ?? "");
  const [station, setStation] = useState(() => localStorage.getItem("vales:station") ?? "Mesón 1");
  const [started, setStarted] = useState(false);
  const [mode, setMode] = useState<Mode>("scan");
  const [result, setResult] = useState<RedeemResponse | null>(null);
  const [working, setWorking] = useState(false);
  const lastRaw = useRef<{ value: string; at: number }>({ value: "", at: 0 });

  const load = useCallback(async () => {
    try {
      const d = await valesApi<StaffOverview>(`events/${id}`, auth);
      setInfo(d);
      setError(null);
      setProductId((p) => (d.products.some((x) => x.id === p) ? p : (d.products[0]?.id ?? "")));
    } catch (e) {
      if (e instanceof ValesError) setError(e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    load();
    const t = window.setInterval(() => document.visibilityState === "visible" && load(), 10000);
    return () => window.clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (productId) localStorage.setItem(`vales:product:${id}`, productId);
  }, [id, productId]);

  const submit = useCallback(
    async (body: Record<string, unknown>) => {
      if (working || !productId) return;
      setWorking(true);
      try {
        const r = await valesApi<RedeemResponse>(`events/${id}/redeem`, { ...auth, body: { ...body, productId, station } });
        if (r.result === "ok") feedbackOk();
        else feedbackNo();
        setResult(r);
        load();
      } catch (e) {
        feedbackNo();
        setResult({ result: "invalid", lastStation: e instanceof ValesError ? e.message : null });
      } finally {
        setWorking(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [working, productId, station, id, load],
  );

  const onScan = useCallback(
    (value: string) => {
      if (result || working) return;
      const now = Date.now();
      if (value === lastRaw.current.value && now - lastRaw.current.at < 4000) return;
      lastRaw.current = { value, at: now };
      submit({ code: value });
    },
    [result, working, submit],
  );

  const { videoRef, state } = useQrScanner(started && mode === "scan" && !result, onScan);

  if (!keys.staff && !keys.admin) {
    return (
      <div className="vales min-h-screen bg-[#f5f5f7]">
        <EmptyState icon={<Lock className="mx-auto h-12 w-12 text-[#86868b]" />} title="Necesitas el link del mesón" body="Pídele al organizador el link o QR del mesón." />
      </div>
    );
  }
  if (error?.status === 401) {
    return (
      <div className="vales min-h-screen bg-[#f5f5f7]">
        <EmptyState icon={<Lock className="mx-auto h-12 w-12 text-[#86868b]" />} title="Este link ya no funciona" body="El organizador generó un link nuevo para el mesón. Pídeselo." />
      </div>
    );
  }
  if (!info) return <div className="vales min-h-screen bg-[#f5f5f7]"><Spinner /></div>;

  const product = info.products.find((p) => p.id === productId);
  const stat = info.stats.products.find((p) => p.id === productId);

  if (!started) {
    return (
      <div className="vales flex min-h-screen flex-col bg-[#f5f5f7] text-[#1d1d1f]">
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-10">
          <div className="text-center">
            <div className="text-[13px] font-semibold uppercase tracking-wide text-[#6e6e73]">Mesón</div>
            <h1 className="mt-1 text-balance text-[30px] font-bold leading-tight tracking-tight">{info.event.name}</h1>
          </div>
          <div className="mb-2 ml-4 mt-8 text-[13px] uppercase tracking-wide text-[#6e6e73]">Estoy entregando</div>
          <Card className="p-2">
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(3, info.products.length)}, minmax(0,1fr))` }}>
              {info.products.map((p) => (
                <button key={p.id} onClick={() => setProductId(p.id)} className={cx("flex flex-col items-center gap-1 rounded-[16px] py-4 transition", productId === p.id ? "bg-[#0071e3] text-white" : "bg-[#f5f5f7]")}>
                  <span className="text-3xl">{p.emoji}</span>
                  <span className="text-[15px] font-medium">{p.name}</span>
                </button>
              ))}
            </div>
          </Card>
          <div className="mb-2 ml-4 mt-6 text-[13px] uppercase tracking-wide text-[#6e6e73]">Nombre de este mesón</div>
          <Card className="px-4 py-3">
            <input
              className="w-full bg-transparent text-[17px] focus:outline-none"
              value={station}
              maxLength={30}
              onChange={(e) => {
                setStation(e.target.value);
                localStorage.setItem("vales:station", e.target.value);
              }}
            />
          </Card>
          <Button
            size="lg"
            className="mt-8 w-full"
            disabled={!productId || info.event.status !== "active"}
            onClick={() => {
              primeAudio();
              setStarted(true);
            }}
          >
            <ScanLine className="h-5 w-5" /> Comenzar a entregar
          </Button>
          {info.event.status !== "active" && <p className="mt-3 text-center text-[15px] text-[#d70015]">El evento está cerrado.</p>}
        </main>
      </div>
    );
  }

  return (
    <div className="vales fixed inset-0 flex flex-col bg-black text-white">
      {/* Barra superior */}
      <div className="z-10 flex items-center gap-3 px-4 pb-3 pt-[max(env(safe-area-inset-top),12px)]">
        <button onClick={() => setStarted(false)} className="flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-[15px] font-medium backdrop-blur">
          <span className="text-xl leading-none">{product?.emoji}</span> {product?.name}
        </button>
        <div className="ml-auto text-right">
          <div className="text-[22px] font-bold leading-none tabular-nums">{stat?.remaining ?? "—"}</div>
          <div className="text-[11px] uppercase tracking-wide text-white/60">quedan</div>
        </div>
      </div>

      {/* Cuerpo */}
      <div className="relative flex-1 overflow-hidden">
        {mode === "scan" && (
          <>
            <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full object-cover" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-[68vw] max-h-80 w-[68vw] max-w-80">
                {["left-0 top-0 border-l-4 border-t-4 rounded-tl-3xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-3xl", "left-0 bottom-0 border-l-4 border-b-4 rounded-bl-3xl", "right-0 bottom-0 border-r-4 border-b-4 rounded-br-3xl"].map((c) => (
                  <div key={c} className={cx("absolute h-12 w-12 border-white", c)} />
                ))}
                <div className="vales-scanline absolute inset-x-4 h-0.5 rounded-full bg-white/80 shadow-[0_0_12px_rgba(255,255,255,0.9)]" />
              </div>
            </div>
            <div className="absolute inset-x-0 bottom-6 text-center text-[15px] text-white/85">
              {state === "denied" ? "Permite la cámara en los ajustes del navegador" : state === "unavailable" ? "Cámara no disponible: usa Código o Nombre" : "Apunta al QR del vale"}
            </div>
            {(state === "denied" || state === "unavailable") && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/70">
                <Camera className="h-12 w-12 text-white/50" />
              </div>
            )}
          </>
        )}
        {mode === "code" && <CodeEntry onSubmit={(code) => submit({ code })} working={working} />}
        {mode === "name" && <NameSearch eventId={id} auth={auth} onPick={(participantId) => submit({ participantId, manual: true })} working={working} />}
      </div>

      {/* Modo */}
      <div className="z-10 bg-black px-4 pb-[max(env(safe-area-inset-bottom),14px)] pt-3">
        <div className="mx-auto max-w-md [&_button[aria-selected=false]]:text-white/80 [&_div[role=tablist]]:bg-white/15">
          <Segmented<Mode>
            value={mode}
            onChange={setMode}
            options={[
              { value: "scan", label: <span className="inline-flex items-center gap-1.5"><ScanLine className="h-4 w-4" />Escanear</span> },
              { value: "code", label: <span className="inline-flex items-center gap-1.5"><Keyboard className="h-4 w-4" />Código</span> },
              { value: "name", label: <span className="inline-flex items-center gap-1.5"><Users className="h-4 w-4" />Nombre</span> },
            ]}
          />
        </div>
      </div>

      {result && <ResultOverlay result={result} eventId={id} auth={auth} onClose={() => setResult(null)} onUndone={load} />}
    </div>
  );
}

function CodeEntry({ onSubmit, working }: { onSubmit: (code: string) => void; working: boolean }) {
  const [code, setCode] = useState("");
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  return (
    <form
      className="flex h-full flex-col items-center justify-center gap-6 bg-[#1c1c1e] px-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (clean.length === 8) {
          onSubmit(clean);
          setCode("");
        }
      }}
    >
      <div className="text-center text-[15px] text-white/70">Código del vale impreso</div>
      <input
        autoFocus
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        value={clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean}
        onChange={(e) => setCode(e.target.value)}
        placeholder="XXXX-XXXX"
        className="w-full max-w-xs rounded-2xl bg-white/10 px-4 py-4 text-center font-mono text-[32px] tracking-[0.15em] text-white placeholder:text-white/25 focus:outline-none focus:ring-2 focus:ring-[#0a84ff]"
      />
      <Button size="lg" type="submit" disabled={clean.length !== 8} loading={working} className="w-full max-w-xs">
        Canjear
      </Button>
    </form>
  );
}

function NameSearch({ eventId, auth, onPick, working }: { eventId: string; auth: { staffKey?: string | null; adminKey?: string | null }; onPick: (id: string) => void; working: boolean }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<{ id: string; name: string; group: string | null; status: string }[]>([]);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) {
      setRows([]);
      return;
    }
    const t = window.setTimeout(async () => {
      try {
        const r = await valesApi<{ participants: typeof rows }>(`events/${eventId}/participants?q=${encodeURIComponent(q.trim())}`, auth);
        setRows(r.participants);
      } catch {
        setRows([]);
      }
    }, 200);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, eventId]);

  return (
    <div className="flex h-full flex-col bg-[#1c1c1e] px-4 pt-4">
      <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2.5">
        <Search className="h-4 w-4 text-white/50" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre del niño" className="w-full bg-transparent text-[17px] text-white placeholder:text-white/40 focus:outline-none" />
      </div>
      <p className="mt-2 px-1 text-[13px] text-white/50">Úsalo solo si el niño está presente y no trae su vale. Queda registrado como entrega manual.</p>
      <div className="mt-3 flex-1 overflow-y-auto">
        {rows.map((r) => (
          <div key={r.id} className="mb-2 flex items-center gap-3 rounded-2xl bg-white/[0.07] px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="truncate text-[17px]">{r.name}</div>
              {r.group && <div className="text-[13px] text-white/50">{r.group}</div>}
            </div>
            {confirmId === r.id ? (
              <Button size="sm" variant="success" loading={working} onClick={() => { onPick(r.id); setConfirmId(null); setQ(""); }}>
                Confirmar
              </Button>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => setConfirmId(r.id)}>
                Entregar
              </Button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function ResultOverlay({ result, eventId, auth, onClose, onUndone }: { result: RedeemResponse; eventId: string; auth: { staffKey?: string | null; adminKey?: string | null }; onClose: () => void; onUndone: () => void }) {
  const ok = result.result === "ok";
  const warn = result.result === "expired";
  const [undoing, setUndoing] = useState(false);
  const [undone, setUndone] = useState(false);
  const msg = MESSAGES[result.result];

  // Verde se cierra solo para seguir la fila; rojo espera un toque para que nadie se lo salte.
  useEffect(() => {
    if (!ok || undone) return;
    const t = window.setTimeout(onClose, 3500);
    return () => window.clearTimeout(t);
  }, [ok, undone, onClose]);

  const bg = undone ? "bg-[#3a3a3c]" : ok ? "bg-[#30d158]" : warn ? "bg-[#ff9f0a]" : "bg-[#ff453a]";
  const Icon = ok ? CheckCircle2 : warn ? Clock : XCircle;

  return (
    <div className={cx("vales-pop fixed inset-0 z-50 flex flex-col items-center justify-center px-6 text-center text-white", bg)} onClick={onClose} role="alert">
      {undone ? (
        <>
          <Undo2 className="h-20 w-20" strokeWidth={1.6} />
          <div className="mt-4 text-[34px] font-bold tracking-tight">Canje deshecho</div>
          <div className="mt-2 text-[17px] text-white/85">El vale vuelve a estar disponible.</div>
        </>
      ) : (
        <>
          <Icon className="h-24 w-24" strokeWidth={1.6} />
          {result.participant && <div className="mt-6 text-balance text-[40px] font-bold leading-[1.05] tracking-tight">{result.participant.name}</div>}
          {result.participant?.group && <div className="mt-1 text-[17px] text-white/80">{result.participant.group}</div>}
          <div className="mt-5 rounded-full bg-black/15 px-5 py-2 text-[22px] font-semibold">
            {ok ? `${msg.title} 1 ${result.product?.emoji ?? ""} ${result.product?.name ?? ""}` : msg.title}
          </div>
          <div className="mt-4 max-w-sm text-[17px] leading-snug text-white/90">
            {ok
              ? result.qty && result.qty > 1
                ? `Le quedan ${result.remaining} de ${result.qty}.`
                : result.method === "manual"
                  ? "Entrega manual registrada."
                  : ""
              : result.result === "already"
                ? `Se canjeó a las ${timeOf(result.lastAt)}${result.lastStation ? ` en ${result.lastStation}` : ""}. No entregues.`
                : msg.body}
          </div>
          {ok && result.redemptionId && (
            <button
              className="mt-10 inline-flex items-center gap-2 rounded-full bg-black/20 px-5 py-2.5 text-[15px] font-medium"
              disabled={undoing}
              onClick={async (e) => {
                e.stopPropagation();
                setUndoing(true);
                try {
                  await valesApi(`events/${eventId}/redemptions/${result.redemptionId}/undo`, { ...auth, method: "POST", body: {} });
                  setUndone(true);
                  onUndone();
                  window.setTimeout(onClose, 1800);
                } catch (err) {
                  alert(err instanceof ValesError ? err.message : "No se pudo deshacer.");
                } finally {
                  setUndoing(false);
                }
              }}
            >
              <Undo2 className="h-4 w-4" /> Me equivoqué, deshacer
            </button>
          )}
          {!ok && <div className="mt-10 text-[15px] text-white/80">Toca para seguir</div>}
        </>
      )}
    </div>
  );
}
