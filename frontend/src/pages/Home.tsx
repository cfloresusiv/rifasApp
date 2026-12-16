import type { PublicRaffle } from "@/api/types";
import { useFetch } from "@/hooks/useFetch";
import { ArrowRight, CalendarDays, Ticket } from "lucide-react";
import { Link } from "react-router-dom";

export default function Home() {
  const { status, data, error } = useFetch<{ raffles: PublicRaffle[] }>("/public/raffles");

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      <div className="pointer-events-none fixed inset-0 opacity-70">
        <div className="absolute -left-40 -top-48 h-[520px] w-[520px] rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="absolute -right-40 top-24 h-[520px] w-[520px] rounded-full bg-cyan-500/20 blur-3xl" />
        <div className="absolute bottom-[-260px] left-1/3 h-[620px] w-[620px] rounded-full bg-fuchsia-500/10 blur-3xl" />
      </div>

      <header className="relative mx-auto max-w-6xl px-6 pt-14">
        <div className="flex items-center gap-3 text-zinc-200">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 ring-1 ring-zinc-800">
            <Ticket className="h-5 w-5 text-emerald-300" />
          </div>
          <div className="text-sm leading-tight">
            <div className="text-zinc-100">Rifas</div>
            <div className="text-zinc-400">participación pública + administración privada</div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Link
              to="/vales"
              className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-sm text-zinc-200 ring-1 ring-zinc-800 transition hover:bg-zinc-800"
            >
              🍦 Vales
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-sm text-zinc-200 ring-1 ring-zinc-800 transition hover:bg-zinc-800"
            >
              Acceso organizador
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-12">
          <div className="md:col-span-7">
            <h1 className="text-balance text-4xl font-semibold tracking-tight md:text-5xl">
              Rifas claras, pagadas por depósito, sorteadas en pantalla.
            </h1>
            <p className="mt-4 max-w-xl text-pretty text-base leading-relaxed text-zinc-300">
              Elige una rifa, selecciona tu número por alumno/talonario y confirma tu reserva. El organizador valida el
              depósito y el sorteo queda registrado.
            </p>
          </div>

          <div className="md:col-span-5">
            <div className="rounded-2xl bg-zinc-900/40 p-5 ring-1 ring-zinc-800 backdrop-blur">
              <div className="text-xs uppercase tracking-[0.22em] text-zinc-400">Cómo funciona</div>
              <ul className="mt-3 space-y-2 text-sm text-zinc-300">
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  Elige un número por alumno/talonario.
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  Reserva y paga por depósito con tu referencia.
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  El organizador valida y sortea en pantalla.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-6 pb-16 pt-10">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-[0.22em] text-zinc-400">Rifas públicas</div>
            <div className="mt-2 text-lg font-medium text-zinc-100">Elige una rifa para participar</div>
          </div>
          <div className="text-sm text-zinc-400">
            {status === "loading" ? "Cargando…" : `${data?.raffles.length ?? 0} disponible(s)`}
          </div>
        </div>

        {status === "error" ? (
          <div className="mt-6 rounded-2xl bg-red-500/10 p-5 text-sm text-red-200 ring-1 ring-red-500/20">{error}</div>
        ) : null}

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {status === "loading" ? (
            Array.from({ length: 2 }).map((_, idx) => (
              <div key={idx} className="h-40 animate-pulse rounded-2xl bg-zinc-900/50 ring-1 ring-zinc-800" />
            ))
          ) : (
            data?.raffles.map((r) => (
              <Link
                to={`/r/${r.slug}`}
                key={r.id}
                className="group relative overflow-hidden rounded-2xl bg-zinc-900/40 p-5 ring-1 ring-zinc-800 backdrop-blur transition hover:bg-zinc-900/60"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-lg font-semibold text-zinc-50">{r.title}</div>
                    <div className="mt-1 line-clamp-2 text-sm text-zinc-300">
                      {r.description ?? "Sin descripción"}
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
                      {new Date(r.draw_at).toLocaleString("es-CL", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-2 text-sm text-zinc-200 transition group-hover:text-zinc-50">
                    Ver rifa
                    <ArrowRight className="h-4 w-4" />
                  </div>
                </div>

                <div className="pointer-events-none absolute inset-0 opacity-0 transition group-hover:opacity-100">
                  <div className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-emerald-500/10 blur-2xl" />
                </div>
              </Link>
            ))
          )}
        </div>
      </main>
    </div>
  );
}

