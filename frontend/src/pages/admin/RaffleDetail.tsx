import { apiRequest } from "@/api/client";
import type { Payment, RaffleAdminDetail } from "@/api/types";
import { useFetch } from "@/hooks/useFetch";
import { ArrowLeft, CheckCircle2, Loader2, Plus, Sparkles } from "lucide-react";
import { FormEvent, useState } from "react";
import { Link, useParams } from "react-router-dom";

export default function RaffleDetail() {
  const { id } = useParams();
  const { status, data, error, run } = useFetch<{ raffle: RaffleAdminDetail }>(id ? `/raffles/${id}` : null);

  const [studentName, setStudentName] = useState("");
  const [bookletCount, setBookletCount] = useState("");
  const [bookletStudentId, setBookletStudentId] = useState<number | null>(null);
  const [prizeForm, setPrizeForm] = useState({ title: "", description: "", prize_order: 0, al_agua_offset: 0 });
  const [seed, setSeed] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-50">
        <div className="mx-auto max-w-5xl px-6 py-14">
          <div className="h-8 w-48 animate-pulse rounded-xl bg-zinc-900/50 ring-1 ring-zinc-800" />
          <div className="mt-5 h-72 animate-pulse rounded-2xl bg-zinc-900/50 ring-1 ring-zinc-800" />
        </div>
      </div>
    );
  }

  if (status === "error" || !data) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-14">
        <div className="rounded-2xl bg-red-500/10 p-5 text-sm text-red-200 ring-1 ring-red-500/20">{error}</div>
      </div>
    );
  }

  const raffle = data.raffle;
  const pendingPayments = raffle.payments.filter((p) => p.status === "pending");

  const doAction = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    setActionError(null);
    setActionMsg(null);
    try {
      await fn();
      setActionMsg(msg);
      run(`/raffles/${id}`);
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  };

  async function addStudent(e: FormEvent) {
    e.preventDefault();
    if (!studentName.trim()) return;
    await doAction(
      () => apiRequest(`/raffles/${raffle.id}/students`, { method: "POST", json: { display_name: studentName.trim() } }),
      "Estudiante agregado",
    );
    setStudentName("");
  }

  async function addBooklet(e: FormEvent) {
    e.preventDefault();
    if (!bookletStudentId || !bookletCount) return;
    await doAction(
      () =>
        apiRequest(`/students/${bookletStudentId}/booklets`, {
          method: "POST",
          json: { ticket_count: Number(bookletCount) },
        }),
      "Talonario agregado",
    );
    setBookletCount("");
  }

  async function addPrize(e: FormEvent) {
    e.preventDefault();
    await doAction(
      () => apiRequest(`/raffles/${raffle.id}/prizes`, { method: "POST", json: { ...prizeForm, prize_order: Number(prizeForm.prize_order) } }),
      "Premio agregado",
    );
    setPrizeForm({ title: "", description: "", prize_order: 0, al_agua_offset: 0 });
  }

  async function validate(payment: Payment) {
    if (!window.confirm(`¿Confirmar el pago #${payment.id}?`)) return;
    await doAction(() => apiRequest(`/payments/${payment.id}/validate`, { method: "POST" }), "Pago validado");
  }

  async function runDraw() {
    if (!window.confirm("¿Ejecutar el sorteo? Se registrará un resultado por premio.")) return;
    await doAction(
      () => apiRequest(`/raffles/${raffle.id}/draws`, { method: "POST", json: seed.trim() ? { seed: seed.trim() } : {} }),
      "Sorteo ejecutado",
    );
  }

  const inputClass =
    "mt-1 w-full rounded-xl bg-zinc-950/40 px-3 py-2 text-sm text-zinc-50 ring-1 ring-zinc-800 outline-none focus:ring-emerald-500/30";
  const cardClass = "rounded-2xl bg-zinc-900/40 p-5 ring-1 ring-zinc-800 backdrop-blur";

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      <div className="mx-auto max-w-5xl px-6 py-10">
        <Link to="/admin" className="inline-flex items-center gap-2 text-sm text-zinc-300 hover:text-zinc-50">
          <ArrowLeft className="h-4 w-4" />
          Mis rifas
        </Link>

        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">{raffle.title}</h1>
            <p className="mt-1 text-sm text-zinc-400">
              {new Date(raffle.draw_at).toLocaleString("es-CL", { dateStyle: "medium", timeStyle: "short" })} ·{" "}
              {raffle.ticket_value_amount.toLocaleString("es-CL")} {raffle.currency}
            </p>
          </div>
          <Link
            to={`/raffles/${raffle.id}/edit`}
            className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-sm text-zinc-200 ring-1 ring-zinc-800 hover:bg-zinc-800"
          >
            Editar rifa
          </Link>
        </div>

        {actionError ? (
          <div className="mt-4 rounded-xl bg-red-500/10 p-4 text-sm text-red-200 ring-1 ring-red-500/20">{actionError}</div>
        ) : null}
        {actionMsg ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-500/10 p-4 text-sm text-emerald-200 ring-1 ring-emerald-500/20">
            <CheckCircle2 className="h-4 w-4" />
            {actionMsg}
          </div>
        ) : null}

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className={cardClass}>
            <h2 className="text-sm font-semibold text-zinc-100">Estudiantes</h2>
            <ul className="mt-3 space-y-2">
              {raffle.students.map((s) => (
                <li key={s.id} className="flex items-center justify-between rounded-xl bg-zinc-950/30 px-3 py-2 ring-1 ring-zinc-800">
                  <div>
                    <div className="text-sm text-zinc-100">{s.display_name}</div>
                    <div className="text-xs text-zinc-400">{s.booklets.length} talonario(s)</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBookletStudentId(s.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2 py-1 text-xs text-zinc-200 ring-1 ring-zinc-800 hover:bg-zinc-800"
                  >
                    <Plus className="h-3 w-3" />
                    Talonario
                  </button>
                </li>
              ))}
            </ul>

            <form onSubmit={addStudent} className="mt-4 flex gap-2">
              <input
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="Nombre del estudiante"
                className={inputClass}
                required
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400"
              >
                <Plus className="h-4 w-4" />
                Agregar
              </button>
            </form>
          </div>

          <div className={cardClass}>
            <h2 className="text-sm font-semibold text-zinc-100">Agregar talonario</h2>
            <form onSubmit={addBooklet} className="mt-3 space-y-3">
              <label className="block">
                <div className="text-xs text-zinc-400">Estudiante</div>
                <select
                  value={bookletStudentId ?? ""}
                  onChange={(e) => setBookletStudentId(e.target.value ? Number(e.target.value) : null)}
                  className={inputClass}
                  required
                >
                  <option value="">Seleccionar…</option>
                  {raffle.students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.display_name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <div className="text-xs text-zinc-400">Cantidad de números</div>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={bookletCount}
                  onChange={(e) => setBookletCount(e.target.value)}
                  className={inputClass}
                  required
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-zinc-900 px-4 py-2 text-sm text-zinc-200 ring-1 ring-zinc-800 hover:bg-zinc-800"
              >
                Crear talonario
              </button>
            </form>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className={cardClass}>
            <h2 className="text-sm font-semibold text-zinc-100">Premios</h2>
            <ul className="mt-3 space-y-2">
              {raffle.prizes.map((p) => (
                <li key={p.id} className="flex items-center justify-between rounded-xl bg-zinc-950/30 px-3 py-2 ring-1 ring-zinc-800">
                  <div>
                    <div className="text-sm text-zinc-100">
                      #{p.prize_order} · {p.title}
                    </div>
                    <div className="text-xs text-zinc-400">{p.al_agua_offset > 0 ? `${p.al_agua_offset} al agua` : "Sin offset"}</div>
                  </div>
                </li>
              ))}
            </ul>

            <form onSubmit={addPrize} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <div className="text-xs text-zinc-400">Orden</div>
                  <input
                    type="number"
                    min={1}
                    value={prizeForm.prize_order}
                    onChange={(e) => setPrizeForm((f) => ({ ...f, prize_order: Number(e.target.value) }))}
                    className={inputClass}
                    required
                  />
                </label>
                <label className="block">
                  <div className="text-xs text-zinc-400">Al agua</div>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={prizeForm.al_agua_offset}
                    onChange={(e) => setPrizeForm((f) => ({ ...f, al_agua_offset: Number(e.target.value) }))}
                    className={inputClass}
                  />
                </label>
              </div>
              <label className="block">
                <div className="text-xs text-zinc-400">Título</div>
                <input
                  value={prizeForm.title}
                  onChange={(e) => setPrizeForm((f) => ({ ...f, title: e.target.value }))}
                  className={inputClass}
                  required
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400"
              >
                <Plus className="h-4 w-4" />
                Agregar premio
              </button>
            </form>
          </div>

          <div className={cardClass}>
            <h2 className="text-sm font-semibold text-zinc-100">Pagos pendientes ({pendingPayments.length})</h2>
            {pendingPayments.length === 0 ? (
              <p className="mt-3 text-sm text-zinc-400">No hay pagos por validar.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {pendingPayments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between rounded-xl bg-zinc-950/30 px-3 py-2 ring-1 ring-zinc-800">
                    <div>
                      <div className="text-sm text-zinc-100">Pago #{p.id}</div>
                      <div className="text-xs text-zinc-400">
                        {p.reservation?.buyer_name ?? "Comprador"} · {p.reference ? `Ref: ${p.reference}` : "sin referencia"}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => validate(p)}
                      className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
                    >
                      Validar
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-5 border-t border-zinc-800 pt-4">
              <h2 className="text-sm font-semibold text-zinc-100">Sorteo</h2>
              <div className="mt-2 flex gap-2">
                <input
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                  placeholder="Semilla (opcional)"
                  className={inputClass}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={runDraw}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-zinc-900 px-3 py-2 text-sm text-zinc-200 ring-1 ring-zinc-800 hover:bg-zinc-800"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  Sortear
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
