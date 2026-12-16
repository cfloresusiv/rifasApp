import { Printer, Scissors } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { formatPrintCode, printPayload } from "../../../server/vales/crypto.ts";
import { valesApi, ValesError, type AdminOverview } from "@/vales/api";
import { loginPath } from "@/vales/session";
import { takeKey } from "@/vales/keys";
import { QrCode } from "@/vales/QrCode";
import { Button, EmptyState, NavBar, Screen, Segmented, Spinner, dateLabel } from "@/vales/ui";

export default function ValesPrint() {
  const { id = "" } = useParams();
  const [adminKey] = useState(() => takeKey("admin", id));
  const [data, setData] = useState<AdminOverview | null>(null);
  const [denied, setDenied] = useState(false);
  const [which, setWhich] = useState<"all" | "unbound">("all");

  useEffect(() => {
    valesApi<AdminOverview>(`events/${id}`, { adminKey })
      .then(setData)
      .catch((e) => setDenied(e instanceof ValesError && e.status === 401));
  }, [adminKey, id]);

  if (denied)
    return (
      <Screen>
        <NavBar />
        <EmptyState
          icon="🔒"
          title="Ingresa para ver este evento"
          action={<Link to={loginPath()} className="inline-flex h-11 items-center rounded-full bg-[#0071e3] px-6 text-[17px] font-medium text-white">Ingresar</Link>}
        />
      </Screen>
    );
  if (!data) return <Screen><NavBar back={`/vales/e/${id}`} /><Spinner /></Screen>;

  const people = data.participants.filter((p) => p.status === "active" && (which === "all" || !p.deviceBound));
  const productsLine = data.products.map((p) => `${p.qty > 1 ? `${p.qty} ` : "1 "}${p.emoji} ${p.name}`).join(" · ");

  return (
    <Screen className="print:bg-white">
      <NavBar back={`/vales/e/${id}`} title="Imprimir" />
      <div className="mx-auto max-w-3xl px-5 py-6 print:hidden">
        <h1 className="text-[28px] font-bold tracking-tight">Vales impresos</h1>
        <p className="mt-1 text-[15px] leading-snug text-[#6e6e73]">
          8 por hoja carta o A4. Cada vale tiene un QR y un código únicos, válidos una sola vez. Recórtalos y entrégalos en
          mano a cada niño.
        </p>
        <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center">
          <div className="md:w-96">
            <Segmented
              value={which}
              onChange={setWhich}
              options={[
                { value: "all", label: `Todos (${data.participants.filter((p) => p.status === "active").length})` },
                { value: "unbound", label: "Sin celular" },
              ]}
            />
          </div>
          <Button onClick={() => window.print()} disabled={people.length === 0}>
            <Printer className="h-5 w-5" /> Imprimir {people.length}
          </Button>
        </div>
        {which === "unbound" && (
          <p className="mt-2 text-[13px] text-[#86868b]">Solo los niños cuyo vale digital aún no se abre en ningún teléfono.</p>
        )}
      </div>

      <div className="vales-print-sheet mx-auto grid max-w-3xl grid-cols-2 gap-0 px-5 pb-16 print:max-w-none print:p-0">
        {people.map((p) => (
          <div key={p.id} className="vales-print-card relative flex gap-3 border border-dashed border-black/25 bg-white p-4">
            <Scissors className="absolute -left-2 -top-2 h-3.5 w-3.5 text-black/30 print:hidden" />
            <QrCode value={printPayload(id, p.printCode)} className="h-28 w-28 shrink-0" label={`QR de ${p.name}`} />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-black/50">{data.event.orgName ?? "Vale"}</div>
              <div className="truncate text-[12px] text-black/70">{data.event.name}</div>
              <div className="mt-1 text-[18px] font-bold leading-tight">{p.name}</div>
              {p.group && <div className="text-[11px] text-black/60">{p.group}</div>}
              <div className="mt-1.5 text-[12px]">{productsLine}</div>
              <div className="mt-1.5 font-mono text-[15px] font-semibold tracking-[0.12em]">{formatPrintCode(p.printCode)}</div>
              <div className="text-[9px] text-black/50">
                Un solo uso · personal · {dateLabel(data.event.eventDate)}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Screen>
  );
}
