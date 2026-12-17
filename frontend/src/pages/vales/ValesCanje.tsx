// QR del afiche del mesón. No identifica casa: si este navegador ya abrió el link personal de una
// casa de este evento, sigue a ese link con el QR listo; si no, pide abrir el link de WhatsApp.
import { MessageCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { valesApi, ValesError, type SelfInfo } from "@/vales/api";
import { houseKey } from "@/vales/houses";
import { deviceId } from "@/vales/keys";
import { Button, Card, EmptyState, Screen, Spinner } from "@/vales/ui";

export default function ValesCanje() {
  const { code = "" } = useParams();
  const navigate = useNavigate();
  const [info, setInfo] = useState<SelfInfo | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "offline">("loading");

  const load = useCallback(async () => {
    try {
      const data = await valesApi<SelfInfo>(`c/${code}`, { device: deviceId() });
      const token = localStorage.getItem(houseKey(data.event.id));
      if (token) {
        navigate(`/h/${token}?c=${encodeURIComponent(code)}`, { replace: true });
        return;
      }
      setInfo(data);
      setState("ok");
    } catch (e) {
      if (e instanceof ValesError && e.status === 404) setState("missing");
      else setState("offline");
    }
  }, [code, navigate]);

  useEffect(() => {
    load();
  }, [load]);

  if (state === "loading") return <Screen><Spinner label="Abriendo…" /></Screen>;
  if (state === "missing")
    return (
      <Screen>
        <EmptyState icon="🤔" title="Este QR no es de ningún evento" body="Revisa que estés escaneando el afiche correcto." />
      </Screen>
    );
  if (state === "offline" || !info)
    return (
      <Screen>
        <EmptyState icon="📶" title="Sin conexión" body="No pudimos abrir el evento. Revisa tu internet." action={<Button onClick={load}>Reintentar</Button>} />
      </Screen>
    );

  const what = info.products.map((p) => `${p.emoji} ${p.name.toLowerCase()}`).join(" o ");
  return (
    <Screen>
      <main className="mx-auto max-w-md px-4 pb-6 pt-[max(env(safe-area-inset-top),24px)] text-center">
        <div className="text-[13px] font-semibold uppercase tracking-wide text-[#6e6e73]">{info.event.name}</div>
        <h1 className="mt-2 text-[32px] font-bold leading-tight tracking-tight">Abre el link de tu casa</h1>
        <p className="mt-3 text-[17px] leading-snug text-[#6e6e73]">
          Para retirar {what} necesitas el link personal que te llegó por WhatsApp.
        </p>
        <Card className="mt-6 p-5 text-left">
          <ol className="list-decimal space-y-2 pl-5 text-[17px] leading-snug">
            <li>
              Abre WhatsApp y toca el link que te mandó el organizador <MessageCircle className="inline h-4 w-4 text-[#34c759]" />
            </li>
            <li>Toca “Escanear QR del mesón”.</li>
            <li>Elige cuántos retiras y muestra la pantalla verde.</li>
          </ol>
        </Card>
        <p className="mt-4 text-[13px] leading-snug text-[#86868b]">¿No te llegó? Pídeselo al organizador o en el mesón.</p>
      </main>
    </Screen>
  );
}
