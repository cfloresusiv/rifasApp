import { apiRequest } from "@/api/client";
import type { RafflePublicDetail } from "@/api/types";
import { useFetch } from "@/hooks/useFetch";
import { useCartStore } from "@/stores/cart";
import { ArrowLeft, CheckCircle2, Copy, Loader2 } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

type ReservationResponse = { reservation: { id: number } };
type PaymentResponse = { payment: { id: number } };

export default function Checkout() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { tickets, clear, raffleSlug } = useCartStore();

  const { status, data, error: loadError } = useFetch<{ raffle: RafflePublicDetail }>(
    slug ? `/public/raffles/${slug}` : null,
  );
  const raffle = data?.raffle ?? null;

  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [reference, setReference] = useState("");
  const [statusForm, setStatusForm] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [reservationId, setReservationId] = useState<number | null>(null);
  const [paymentId, setPaymentId] = useState<number | null>(null);

  const total = useMemo(() => {
    if (!raffle) return 0;
    return tickets.length * raffle.ticket_value_amount;
  }, [tickets.length, raffle]);

  useEffect(() => {
    if (!slug) return;
    if (raffleSlug !== slug || tickets.length === 0) {
      navigate(`/r/${slug}`);
    }
  }, [raffleSlug, tickets.length, slug, navigate]);

  const emailValid = buyerEmail === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!slug) return;

    if (!buyerName.trim()) {
      setStatusForm("error");
      setError("Ingresa tu nombre para continuar.");
      return;
    }
    if (!emailValid) {
      setStatusForm("error");
      setError("El correo ingresado no es válido.");
      return;
    }

    setStatusForm("loading");
    setError(null);

    try {
      const reservation = await apiRequest<ReservationResponse>(`/public/raffles/${slug}/reservations`, {
        method: "POST",
        json: {
          buyer_name: buyerName.trim(),
          buyer_email: buyerEmail.trim() || null,
          buyer_phone: buyerPhone.trim() || null,
          ticket_ids: tickets.map((t) => t.id),
        },
      });

      setReservationId(reservation.reservation.id);

      const payment = await apiRequest<PaymentResponse>(`/public/reservations/${reservation.reservation.id}/payments`, {
        method: "POST",
        json: { reference: reference.trim() || null },
      });

      setPaymentId(payment.payment.id);
      setStatusForm("done");
      clear();
    } catch (err: unknown) {
      setStatusForm("error");
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  if (status === "loading" || !raffle) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-50">
        <div className="mx-auto max-w-3xl px-6 py-14">
          <div className="h-10 w-52 animate-pulse rounded-2xl bg-zinc-900/50 ring-1 ring-zinc-800" />
          <div className="mt-5 h-48 animate-pulse rounded-2xl bg-zinc-900/50 ring-1 ring-zinc-800" />
        </div>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-50">
        <div className="mx-auto max-w-3xl px-6 py-14">
          <div className="rounded-2xl bg-red-500/10 p-5 text-sm text-red-200 ring-1 ring-red-500/20">{loadError}</div>
          <Link
            to="/"
            className="mt-4 inline-flex items-center gap-2 text-sm text-zinc-300 hover:text-zinc-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al inicio
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      <div className="mx-auto max-w-3xl px-6 py-12">
        <Link to={`/r/${raffle.slug}`} className="inline-flex items-center gap-2 text-sm text-zinc-300 hover:text-zinc-50">
          <ArrowLeft className="h-4 w-4" />
          Volver a la rifa
        </Link>

        <h1 className="mt-6 text-3xl font-semibold tracking-tight">Reserva y pago por depósito</h1>
        <p className="mt-2 text-sm text-zinc-300">
          Estás reservando <span className="font-medium text-zinc-50">{tickets.length}</span> número(s) en{" "}
          <span className="font-medium text-zinc-50">{raffle.title}</span>.
        </p>

        {statusForm === "done" ? (
          <div className="mt-8 rounded-2xl bg-emerald-500/10 p-5 ring-1 ring-emerald-500/20">
            <div className="flex items-center gap-2 text-emerald-200">
              <CheckCircle2 className="h-5 w-5" />
              <div className="text-sm font-medium">Reserva creada</div>
            </div>
            <div className="mt-3 grid gap-2 text-sm text-zinc-200">
              <div>
                Reserva: <span className="font-medium text-zinc-50">#{reservationId}</span>
              </div>
              <div>
                Pago: <span className="font-medium text-zinc-50">#{paymentId}</span>
              </div>
            </div>
            <div className="mt-4 rounded-xl bg-zinc-950/40 p-4 ring-1 ring-zinc-800">
              <div className="text-xs uppercase tracking-[0.22em] text-zinc-400">Instrucciones</div>
              <div className="mt-2 text-sm text-zinc-200">
                Deposita/transferencia por{" "}
                <span className="font-medium text-zinc-50">
                  {total.toLocaleString("es-CL")} {raffle.currency}
                </span>{" "}
                e indica como referencia:{" "}
                <span className="font-medium text-zinc-50">{reference.trim() || `Reserva ${reservationId}`}</span>
              </div>
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(reference.trim() || `Reserva ${reservationId}`)}
                className="mt-3 inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-3 py-2 text-xs text-zinc-200 ring-1 ring-zinc-800 hover:bg-zinc-800"
              >
                <Copy className="h-4 w-4" />
                Copiar referencia
              </button>
            </div>
            <div className="mt-5">
              <Link
                to="/"
                className="inline-flex items-center justify-center rounded-xl bg-zinc-900 px-4 py-2 text-sm text-zinc-200 ring-1 ring-zinc-800 hover:bg-zinc-800"
              >
                Volver al inicio
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-8 space-y-4 rounded-2xl bg-zinc-900/40 p-5 ring-1 ring-zinc-800 backdrop-blur">
            {statusForm === "error" && error ? (
              <div className="rounded-xl bg-red-500/10 p-4 text-sm text-red-200 ring-1 ring-red-500/20">{error}</div>
            ) : null}

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <div className="text-xs text-zinc-400">Nombre</div>
                <input
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-zinc-950/40 px-3 py-2 text-sm text-zinc-50 ring-1 ring-zinc-800 outline-none focus:ring-emerald-500/30"
                  placeholder="Tu nombre"
                  required
                />
              </label>
              <label className="block">
                <div className="text-xs text-zinc-400">Teléfono (opcional)</div>
                <input
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-zinc-950/40 px-3 py-2 text-sm text-zinc-50 ring-1 ring-zinc-800 outline-none focus:ring-emerald-500/30"
                  placeholder="+56 9 …"
                />
              </label>
            </div>

            <label className="block">
              <div className="text-xs text-zinc-400">Email (opcional)</div>
              <input
                value={buyerEmail}
                onChange={(e) => setBuyerEmail(e.target.value)}
                className="mt-1 w-full rounded-xl bg-zinc-950/40 px-3 py-2 text-sm text-zinc-50 ring-1 ring-zinc-800 outline-none focus:ring-emerald-500/30"
                placeholder="correo@ejemplo.cl"
                type="email"
              />
            </label>

            <label className="block">
              <div className="text-xs text-zinc-400">Referencia para el depósito (opcional)</div>
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="mt-1 w-full rounded-xl bg-zinc-950/40 px-3 py-2 text-sm text-zinc-50 ring-1 ring-zinc-800 outline-none focus:ring-emerald-500/30"
                placeholder={`Reserva ${reservationId ?? ""}`.trim()}
              />
            </label>

            <div className="rounded-xl bg-zinc-950/30 p-4 ring-1 ring-zinc-800">
              <div className="text-xs uppercase tracking-[0.22em] text-zinc-400">Resumen</div>
              <div className="mt-2 text-sm text-zinc-200">
                Total:{" "}
                <span className="font-medium text-zinc-50">
                  {total.toLocaleString("es-CL")} {raffle.currency}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {tickets
                  .slice()
                  .sort((a, b) => a.number - b.number)
                  .map((t) => (
                    <span key={t.id} className="rounded-lg bg-zinc-900 px-2 py-1 text-xs text-zinc-200 ring-1 ring-zinc-800">
                      #{t.number}
                    </span>
                  ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={statusForm === "loading"}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-300"
            >
              {statusForm === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Crear reserva
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
