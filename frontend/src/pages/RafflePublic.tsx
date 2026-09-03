import type { RafflePublicDetail, Ticket } from "@/api/types";
import { useFetch } from "@/hooks/useFetch";
import { useCartStore } from "@/stores/cart";
import { ArrowLeft, ArrowRight, CheckCircle2, CircleSlash2, LockKeyhole, Ticket as TicketIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

function statusBadge(status: Ticket["status"]) {
  if (status === "available") return "bg-emerald-500/15 text-emerald-200 ring-emerald-500/20";
  if (status === "reserved") return "bg-amber-500/15 text-amber-200 ring-amber-500/20";
  if (status === "paid") return "bg-cyan-500/15 text-cyan-200 ring-cyan-500/20";
  return "bg-zinc-500/15 text-zinc-200 ring-zinc-500/20";
}

export default function RafflePublic() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { tickets: cartTickets, toggleTicket, setRaffle, raffleSlug } = useCartStore();

  const detail = useFetch<{ raffle: RafflePublicDetail }>(slug ? `/public/raffles/${slug}` : null);
  const ticketsRes = useFetch<{ tickets: Ticket[] }>(slug ? `/public/raffles/${slug}/tickets` : null);

  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [selectedBookletId, setSelectedBookletId] = useState<number | null>(null);

  useEffect(() => {
    if (detail.status === "ready") {
      const firstStudent = detail.data.raffle.students[0];
      const firstBooklet = firstStudent?.booklets[0];
      setSelectedStudentId(firstStudent?.id ?? null);
      setSelectedBookletId(firstBooklet?.id ?? null);
    }
  }, [detail.status, detail.data]);

  useEffect(() => {
    if (slug && raffleSlug !== slug) setRaffle(slug);
  }, [slug, raffleSlug, setRaffle]);

  const errorMessage = detail.status === "error" ? detail.error : ticketsRes.status === "error" ? ticketsRes.error : null;

  const filteredTickets = useMemo(() => {
    if (ticketsRes.status !== "ready") return [];
    return ticketsRes.data.tickets.filter((t) => (selectedBookletId ? t.booklet_id === selectedBookletId : true));
  }, [ticketsRes, selectedBookletId]);

  const totalSelected = cartTickets.length;

  if (errorMessage) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-50">
        <div className="mx-auto max-w-5xl px-6 py-16">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-zinc-300 hover:text-zinc-50">
            <ArrowLeft className="h-4 w-4" />
            Volver
          </Link>
          <div className="mt-6 rounded-2xl bg-red-500/10 p-5 text-sm text-red-200 ring-1 ring-red-500/20">{errorMessage}</div>
        </div>
      </div>
    );
  }

  if (detail.status !== "ready") {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-50">
        <div className="mx-auto max-w-5xl px-6 py-16">
          <div className="h-8 w-48 animate-pulse rounded-xl bg-zinc-900/50 ring-1 ring-zinc-800" />
          <div className="mt-6 h-48 animate-pulse rounded-2xl bg-zinc-900/50 ring-1 ring-zinc-800" />
        </div>
      </div>
    );
  }

  const raffle = detail.data.raffle;
  const selectedStudent = raffle.students.find((s) => s.id === selectedStudentId) ?? raffle.students[0];
  const selectedBooklet =
    selectedStudent?.booklets.find((b) => b.id === selectedBookletId) ?? selectedStudent?.booklets[0];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      <header className="mx-auto max-w-6xl px-6 pt-10">
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-zinc-300 hover:text-zinc-50">
            <ArrowLeft className="h-4 w-4" />
            Rifas públicas
          </Link>
          <div className="ml-auto flex items-center gap-2 rounded-xl bg-zinc-900/40 px-3 py-2 text-sm ring-1 ring-zinc-800 backdrop-blur">
            <TicketIcon className="h-4 w-4 text-emerald-300" />
            <div className="text-zinc-200">
              {raffle.ticket_value_amount.toLocaleString("es-CL")} {raffle.currency} / número
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-12">
          <div className="md:col-span-8">
            <h1 className="text-balance text-3xl font-semibold tracking-tight md:text-4xl">{raffle.title}</h1>
            <p className="mt-3 max-w-2xl text-pretty text-sm leading-relaxed text-zinc-300">
              {raffle.description ?? "Selecciona números disponibles y reserva para pagar por depósito."}
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              {raffle.prizes.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl bg-zinc-900/40 px-3 py-2 text-xs text-zinc-200 ring-1 ring-zinc-800 backdrop-blur"
                >
                  <span className="text-zinc-400">#{p.prize_order}</span> {p.title}
                  {p.al_agua_offset > 0 ? (
                    <span className="ml-2 text-zinc-400">({p.al_agua_offset} al agua)</span>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          <div className="md:col-span-4">
            <div className="rounded-2xl bg-zinc-900/40 p-5 ring-1 ring-zinc-800 backdrop-blur">
              <div className="text-xs uppercase tracking-[0.22em] text-zinc-400">Carrito</div>
              <div className="mt-3 flex items-center justify-between">
                <div className="text-sm text-zinc-200">{totalSelected} número(s) seleccionado(s)</div>
                <div className="text-sm font-medium text-zinc-50">
                  {(totalSelected * raffle.ticket_value_amount).toLocaleString("es-CL")} {raffle.currency}
                </div>
              </div>
              <button
                type="button"
                disabled={totalSelected === 0}
                onClick={() => navigate(`/r/${raffle.slug}/checkout`)}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-300"
              >
                Ir a reservar
                <ArrowRight className="h-4 w-4" />
              </button>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                <div className="flex items-center gap-2 rounded-xl bg-zinc-950/30 px-3 py-2 ring-1 ring-zinc-800">
                  <CheckCircle2 className="h-4 w-4 text-cyan-300" />
                  <span className="text-zinc-200">Pagado</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-zinc-950/30 px-3 py-2 ring-1 ring-zinc-800">
                  <LockKeyhole className="h-4 w-4 text-amber-300" />
                  <span className="text-zinc-200">Reservado</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-16 pt-8">
        <div className="grid gap-6 md:grid-cols-12">
          <div className="md:col-span-4">
            <div className="rounded-2xl bg-zinc-900/40 p-4 ring-1 ring-zinc-800 backdrop-blur">
              <div className="text-xs uppercase tracking-[0.22em] text-zinc-400">Alumno</div>
              <div className="mt-3 space-y-2">
                {raffle.students.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedStudentId(s.id);
                      setSelectedBookletId(s.booklets[0]?.id ?? null);
                    }}
                    className={`w-full rounded-xl px-3 py-2 text-left text-sm ring-1 transition ${
                      s.id === selectedStudent?.id
                        ? "bg-emerald-500/15 text-emerald-100 ring-emerald-500/20"
                        : "bg-zinc-950/30 text-zinc-200 ring-zinc-800 hover:bg-zinc-900/60"
                    }`}
                  >
                    {s.display_name}
                    <div className="mt-0.5 text-xs text-zinc-400">{s.booklets.length} talonario(s)</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 rounded-2xl bg-zinc-900/40 p-4 ring-1 ring-zinc-800 backdrop-blur">
              <div className="text-xs uppercase tracking-[0.22em] text-zinc-400">Talonario</div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {selectedStudent?.booklets.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBookletId(b.id)}
                    className={`rounded-xl px-3 py-2 text-left text-xs ring-1 transition ${
                      b.id === selectedBooklet?.id
                        ? "bg-cyan-500/15 text-cyan-100 ring-cyan-500/20"
                        : "bg-zinc-950/30 text-zinc-200 ring-zinc-800 hover:bg-zinc-900/60"
                    }`}
                  >
                    <div className="text-sm font-medium">{b.label ?? `#${b.sequence}`}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="md:col-span-8">
            <div className="rounded-2xl bg-zinc-900/40 p-5 ring-1 ring-zinc-800 backdrop-blur">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs uppercase tracking-[0.22em] text-zinc-400">Números</div>
                  <div className="mt-1 text-sm text-zinc-200">
                    {selectedStudent?.display_name} · {selectedBooklet?.label ?? `Talonario ${selectedBooklet?.sequence}`}
                  </div>
                </div>
                <div className="text-xs text-zinc-400">{filteredTickets.length} número(s)</div>
              </div>

              <div className="mt-5 grid grid-cols-5 gap-2 sm:grid-cols-8 md:grid-cols-10">
                {filteredTickets.map((t) => {
                  const isSelected = cartTickets.some((x) => x.id === t.id);
                  const isDisabled = t.status !== "available";

                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={isDisabled}
                      onClick={() =>
                        toggleTicket({
                          id: t.id,
                          studentId: t.student_id,
                          bookletId: t.booklet_id,
                          number: t.number,
                        })
                      }
                      className={`group relative flex h-10 items-center justify-center rounded-xl text-sm font-medium ring-1 transition ${
                        isSelected
                          ? "bg-emerald-400 text-zinc-950 ring-emerald-300"
                          : `bg-zinc-950/40 text-zinc-200 ring-zinc-800 hover:bg-zinc-900/70 ${
                              isDisabled ? "cursor-not-allowed opacity-60 hover:bg-zinc-950/40" : ""
                            }`
                      }`}
                    >
                      {t.number}
                      {t.status !== "available" ? (
                        <span
                          className={`pointer-events-none absolute -bottom-2 left-1/2 hidden -translate-x-1/2 translate-y-full whitespace-nowrap rounded-lg px-2 py-1 text-[10px] ring-1 backdrop-blur group-hover:block ${statusBadge(
                            t.status,
                          )}`}
                        >
                          {t.status === "paid" ? "Pagado" : t.status === "reserved" ? "Reservado" : "Bloqueado"}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 grid gap-2 text-xs text-zinc-300 md:grid-cols-3">
                <div className="flex items-center gap-2 rounded-xl bg-zinc-950/30 px-3 py-2 ring-1 ring-zinc-800">
                  <CheckCircle2 className="h-4 w-4 text-cyan-300" />
                  Pagado (no seleccionable)
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-zinc-950/30 px-3 py-2 ring-1 ring-zinc-800">
                  <LockKeyhole className="h-4 w-4 text-amber-300" />
                  Reservado (no seleccionable)
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-zinc-950/30 px-3 py-2 ring-1 ring-zinc-800">
                  <CircleSlash2 className="h-4 w-4 text-zinc-400" />
                  Bloqueado (no seleccionable)
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
