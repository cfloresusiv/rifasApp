import { apiRequest } from "@/api/client";
import type { RaffleAdminDetail } from "@/api/types";
import { useFetch } from "@/hooks/useFetch";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

const defaultForm = {
  title: "",
  description: "",
  visibility: "public" as "public" | "private",
  draw_at: "",
  ticket_value_amount: 1000,
  currency: "CLP",
  reserve_ttl_minutes: 60,
};

export default function RaffleForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const { status, data, error } = useFetch<{ raffle: RaffleAdminDetail }>(id ? `/raffles/${id}` : null);

  const [form, setForm] = useState(defaultForm);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (isEdit && status === "ready" && data) {
      const r = data.raffle;
      setForm({
        title: r.title,
        description: r.description ?? "",
        visibility: r.visibility,
        draw_at: toDatetimeLocal(r.draw_at),
        ticket_value_amount: r.ticket_value_amount,
        currency: r.currency,
        reserve_ttl_minutes: r.reserve_ttl_minutes,
      });
    }
  }, [isEdit, status, data]);

  function toDatetimeLocal(value: string): string {
    const d = new Date(value);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function set<K extends keyof typeof defaultForm>(key: K, value: (typeof defaultForm)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    try {
      const payload = {
        ...form,
        description: form.description || null,
        draw_at: new Date(form.draw_at).toISOString(),
        reserve_ttl_minutes: Number(form.reserve_ttl_minutes),
        ticket_value_amount: Number(form.ticket_value_amount),
      };
      if (isEdit) {
        await apiRequest(`/raffles/${id}`, { method: "PATCH", json: payload });
      } else {
        const res = await apiRequest<{ raffle: { id: number } }>("/raffles", { method: "POST", json: payload });
        navigate(`/admin/raffles/${res.raffle.id}`, { replace: true });
        return;
      }
      navigate("/admin", { replace: true });
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : "Error");
      setSaving(false);
    }
  }

  const inputClass =
    "mt-1 w-full rounded-xl bg-zinc-950/40 px-3 py-2 text-sm text-zinc-50 ring-1 ring-zinc-800 outline-none focus:ring-emerald-500/30";

  if (isEdit && status === "loading") {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-50">
        <div className="mx-auto max-w-2xl px-6 py-14">
          <div className="h-8 w-48 animate-pulse rounded-xl bg-zinc-900/50 ring-1 ring-zinc-800" />
          <div className="mt-5 h-72 animate-pulse rounded-2xl bg-zinc-900/50 ring-1 ring-zinc-800" />
        </div>
      </div>
    );
  }

  if (isEdit && status === "error") {
    return (
      <div className="mx-auto max-w-2xl px-6 py-14">
        <div className="rounded-2xl bg-red-500/10 p-5 text-sm text-red-200 ring-1 ring-red-500/20">{error}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      <div className="mx-auto max-w-2xl px-6 py-12">
        <Link
          to={isEdit ? `/admin/raffles/${id}` : "/admin"}
          className="inline-flex items-center gap-2 text-sm text-zinc-300 hover:text-zinc-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver
        </Link>

        <h1 className="mt-6 text-3xl font-semibold tracking-tight">{isEdit ? "Editar rifa" : "Nueva rifa"}</h1>

        {saveError ? (
          <div className="mt-4 rounded-xl bg-red-500/10 p-4 text-sm text-red-200 ring-1 ring-red-500/20">{saveError}</div>
        ) : null}

        <form onSubmit={onSubmit} className="mt-6 space-y-4 rounded-2xl bg-zinc-900/40 p-6 ring-1 ring-zinc-800 backdrop-blur">
          <label className="block">
            <div className="text-xs text-zinc-400">Título</div>
            <input value={form.title} onChange={(e) => set("title", e.target.value)} className={inputClass} required maxLength={140} />
          </label>

          <label className="block">
            <div className="text-xs text-zinc-400">Descripción</div>
            <textarea
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              className={`${inputClass} min-h-24 resize-y`}
            />
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <div className="text-xs text-zinc-400">Visibilidad</div>
              <select
                value={form.visibility}
                onChange={(e) => set("visibility", e.target.value as "public" | "private")}
                className={inputClass}
              >
                <option value="public">Pública</option>
                <option value="private">Privada</option>
              </select>
            </label>
            <label className="block">
              <div className="text-xs text-zinc-400">Fecha del sorteo</div>
              <input
                type="datetime-local"
                value={form.draw_at}
                onChange={(e) => set("draw_at", e.target.value)}
                className={inputClass}
                required
              />
            </label>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <label className="block">
              <div className="text-xs text-zinc-400">Valor por número</div>
              <input
                type="number"
                min={1}
                value={form.ticket_value_amount}
                onChange={(e) => set("ticket_value_amount", Number(e.target.value))}
                className={inputClass}
                required
              />
            </label>
            <label className="block">
              <div className="text-xs text-zinc-400">Moneda</div>
              <input
                value={form.currency}
                onChange={(e) => set("currency", e.target.value.toUpperCase())}
                className={inputClass}
                maxLength={3}
              />
            </label>
            <label className="block">
              <div className="text-xs text-zinc-400">Reserva (min)</div>
              <input
                type="number"
                min={1}
                max={1440}
                value={form.reserve_ttl_minutes}
                onChange={(e) => set("reserve_ttl_minutes", Number(e.target.value))}
                className={inputClass}
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-300"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isEdit ? "Guardar cambios" : "Crear rifa"}
          </button>
        </form>
      </div>
    </div>
  );
}
