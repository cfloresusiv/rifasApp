// Afiche para el mesón: un QR grande que cada familia escanea antes de recibir.
import { ExternalLink, Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { valesApi, ValesError, type AdminOverview } from "@/vales/api";
import { canjeMessage, loginPath } from "@/vales/session";
import { canjeLink, takeKey } from "@/vales/keys";
import { QrCode } from "@/vales/QrCode";
import { Button, CopyButton, EmptyState, NavBar, Screen, Spinner, WhatsAppButton, dateLabel } from "@/vales/ui";

export default function ValesAfiche() {
  const { id = "" } = useParams();
  const [adminKey] = useState(() => takeKey("admin", id));
  const [data, setData] = useState<AdminOverview | null>(null);
  const [denied, setDenied] = useState(false);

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
  if (!data?.event.publicCode) return <Screen><NavBar back={`/vales/e/${id}`} /><Spinner /></Screen>;

  const link = canjeLink(data.event.publicCode);
  const emojis = data.products.map((p) => p.emoji).join(" ");
  const what = data.products.map((p) => p.name.toLowerCase()).join(" o ");

  return (
    <Screen className="print:bg-white" footer={false}>
      <NavBar back={`/vales/e/${id}`} title="Afiche" />
      <div className="mx-auto max-w-2xl px-5 py-6 print:hidden">
        <h1 className="text-[28px] font-bold tracking-tight">Afiche con QR</h1>
        <p className="mt-1 text-[15px] leading-snug text-[#6e6e73]">
          Imprímelo y ponlo en el mesón. También puedes mandar el link al grupo de apoderados para que lo tengan a mano.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Imprimir
          </Button>
          <WhatsAppButton size="sm" text={canjeMessage(data.event.name, `tu ${data.products.map((p) => `${p.emoji} ${p.name.toLowerCase()}`).join(" o ")}`, link)} />
          <CopyButton text={link} label="Copiar link" />
          <a href={link} target="_blank" rel="noopener" className="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium text-[#0071e3] hover:bg-[#0071e3]/5">
            <ExternalLink className="h-4 w-4" /> Probar
          </a>
        </div>
      </div>

      <div className="mx-auto max-w-2xl px-5 pb-10 print:max-w-none print:p-0">
        <article className="vales-poster mx-auto flex flex-col items-center rounded-[28px] bg-white px-8 py-10 text-center shadow-[0_8px_30px_rgba(0,0,0,0.08)]">
          {data.event.orgName && (
            <div className="text-[14px] font-semibold uppercase tracking-[0.2em] text-[#6e6e73]">{data.event.orgName}</div>
          )}
          <h2 className="mt-2 text-balance text-[40px] font-extrabold leading-[1.05] tracking-tight">{data.event.name}</h2>
          {data.event.eventDate && <div className="mt-1 text-[17px] capitalize text-[#6e6e73]">{dateLabel(data.event.eventDate)}</div>}

          <div className="mt-6 text-[56px] leading-none">{emojis}</div>
          <div className="mt-3 text-balance text-[26px] font-bold leading-tight tracking-tight">
            Escanea antes de recibir tu {what}
          </div>

          <div className="mt-6 rounded-[24px] border-[6px] border-[#1d1d1f] p-3">
            <QrCode value={link} className="h-[300px] w-[300px] print:h-[110mm] print:w-[110mm]" label="QR para canjear" />
          </div>

          <ol className="mt-8 grid w-full max-w-lg grid-cols-3 gap-3 text-left">
            {[
              ["1", "Escanea", "con la cámara del celular"],
              ["2", "Elige", "el nombre de tu hijo o hija"],
              ["3", "Muestra", "la pantalla verde al recibir"],
            ].map(([n, t, d]) => (
              <li key={n} className="rounded-[18px] bg-[#f5f5f7] p-3 print:border print:border-black/10">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1d1d1f] text-[14px] font-bold text-white">{n}</div>
                <div className="mt-2 text-[17px] font-semibold leading-tight">{t}</div>
                <div className="text-[13px] leading-snug text-[#6e6e73]">{d}</div>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-[13px] text-[#86868b]">Una vez por niño. Sin descargar nada ni registrarse.</p>

          <div className="mt-8 flex items-center gap-2 border-t border-black/10 pt-5 text-[13px] text-[#6e6e73]">
            Desarrollado por <span className="font-semibold tracking-[0.18em] text-[#1d1d1f]">USIV</span>
            <span className="text-[#c7c7cc]">·</span> usiv.cl
          </div>
        </article>
      </div>
    </Screen>
  );
}
