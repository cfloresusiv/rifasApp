import { apiRequest } from "@/api/client";
import type { Raffle } from "@/api/types";
import { useFetch } from "@/hooks/useFetch";
import { useAuthStore } from "@/stores/auth";
import { ArrowRight, CalendarDays, Eye, EyeOff, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";

export default function AdminDashboard() {
  const user = useAuthStore((s) => s.user);
  const { status, data, error, run } = useFetch<{ raffles: Raffle[] }>("/raffles");

  async function removeRaffle(raffle: Raffle) {
    if (!window.confirm(`¿Eliminar la rifa "${raffle.title}"? Esta acción no se puede deshacer.`)) return;
    await apiRequest(`/raffles/${raffle.id}`, { method: "DELETE" });
    run("/raffles");
  }

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mis rifas</h1>
          <p className="mt-1 text-sm text-zinc-400">
            {user?.role === "admin" ? "Vista de todas las rifas del sistema." : "Gestiona tus rifas, estudiantes, talonarios y premios."}
          </p>
        </div>
      </div>

      {status === "error" ? (
        <div className="mt-6 rounded-2xl bg-red-500/10 p-5 text-sm text-red-200 ring-1 ring-red-500/20">{error}</div>
      ) : null}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {status === "loading"
          ? Array.from({ length: 2 }).map((_, idx) => (
              <div key={idx} className="h-36 animate-pulse rounded-2xl bg-zinc-900/50 ring-1 ring-zinc-800" />
            ))
          : data?.raffles.map((r) => (
              <div
                key={r.id}
                className="group relative overflow-hidden rounded-2xl bg-zinc-900/40 p-5 ring-1 ring-zinc-800 backdrop-blur transition hover:bg-zinc-900/60"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-lg font-semibold text-zinc-50">{r.title}</div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        {r.visibility === "public" ? (
                          <Eye className="h-3.5 w-3.5 text-emerald-300" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 text-zinc-500" />
                        )}
                        {r.visibility === "public" ? "Pública" : "Privada"}
                      </span>
                      {user?.role === "admin" && r.owner ? <span>· {r.owner.name}</span> : null}
                    </div>
                  </div>
                  <div className="rounded-xl bg-zinc-950/40 px-3 py-2 text-right ring-1 ring-zinc-800">
                    <div className="text-xs text-zinc-400">Valor</div>
                    <div className="text-sm font-medium text-zinc-50">
                      {r.ticket_value_amount.toLocaleString("es-CL")} {r.currency}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm text-zinc-300">
                    <CalendarDays className="h-4 w-4 text-emerald-300" />
                    <span>
                      {new Date(r.draw_at).toLocaleString("es-CL", { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => removeRaffle(r)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-zinc-400 ring-1 ring-zinc-800 transition hover:bg-red-500/15 hover:text-red-200"
                      title="Eliminar"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <Link
                      to={`/admin/raffles/${r.id}`}
                      className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200 ring-1 ring-zinc-800 transition hover:bg-zinc-800 hover:text-zinc-50"
                    >
                      Gestionar
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
      </div>

      {status === "ready" && data?.raffles.length === 0 ? (
        <div className="mt-6 rounded-2xl bg-zinc-900/40 p-8 text-center ring-1 ring-zinc-800 backdrop-blur">
          <p className="text-sm text-zinc-300">Aún no tienes rifas.</p>
          <Link
            to="/raffles/new"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400"
          >
            Crear tu primera rifa
          </Link>
        </div>
      ) : null}
    </div>
  );
}
