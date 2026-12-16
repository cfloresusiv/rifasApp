import { ChevronRight, Plus, ScanLine, ShieldCheck, Smartphone } from "lucide-react";
import { Link } from "react-router-dom";
import { savedEvents } from "@/vales/keys";
import { Card, Divider, NavBar, Screen } from "@/vales/ui";

const steps = [
  {
    icon: <ScanLine className="h-5 w-5" />,
    title: "Un QR en el mesón",
    body: "Imprimes un afiche. Cada papá lo escanea con la cámara, sin descargar nada ni registrarse.",
  },
  {
    icon: <Smartphone className="h-5 w-5" />,
    title: "Elige a su hijo",
    body: "Toca el nombre y confirma. Se descuenta al instante y aparece una pantalla verde animada.",
  },
  {
    icon: <ShieldCheck className="h-5 w-5" />,
    title: "Sin trampas",
    body: "Cada nombre se canjea una vez, un papá puede canjear por cada uno de sus hijos desde su teléfono y una captura no sirve.",
  },
];

export default function ValesHome() {
  const events = savedEvents();
  return (
    <Screen>
      <NavBar />
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-10">
        <div className="text-center">
          <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-[22px] bg-gradient-to-br from-[#ff9f0a] via-[#ff375f] to-[#bf5af2] text-4xl shadow-lg shadow-[#ff375f]/20">
            🍦
          </div>
          <h1 className="text-balance text-[40px] font-bold leading-[1.05] tracking-tight md:text-[56px]">
            Vales que no se repiten.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-pretty text-[19px] leading-snug text-[#6e6e73]">
            Para fiestas de curso, colegios y eventos: un helado por niño, una colación por persona, sin papeles
            perdidos ni dobles entregas.
          </p>
          <Link
            to="/vales/nuevo"
            className="mt-8 inline-flex h-[52px] items-center gap-2 rounded-full bg-[#0071e3] px-7 text-[17px] font-medium text-white transition hover:bg-[#0077ed] active:scale-[0.98]"
          >
            <Plus className="h-5 w-5" /> Crear evento
          </Link>
        </div>

        {events.length > 0 && (
          <>
            <div className="mb-2 ml-4 mt-12 text-[13px] uppercase tracking-wide text-[#6e6e73]">Mis eventos</div>
            <Card>
              {events.map((e, i) => (
                <div key={e.id}>
                  {i > 0 && <Divider />}
                  <Link to={`/vales/e/${e.id}`} className="flex items-center gap-3 px-4 py-3.5 active:bg-black/[0.03]">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[17px]">{e.name}</div>
                      <div className="text-[13px] text-[#6e6e73]">
                        Creado el {new Date(e.createdAt).toLocaleDateString("es-CL")}
                      </div>
                    </div>
                    <ChevronRight className="h-5 w-5 text-[#c7c7cc]" />
                  </Link>
                </div>
              ))}
            </Card>
          </>
        )}

        <div className="mt-12 grid gap-3 md:grid-cols-3">
          {steps.map((s) => (
            <Card key={s.title} className="p-5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0071e3]/10 text-[#0071e3]">
                {s.icon}
              </div>
              <div className="mt-3 text-[17px] font-semibold tracking-tight">{s.title}</div>
              <div className="mt-1 text-[15px] leading-snug text-[#6e6e73]">{s.body}</div>
            </Card>
          ))}
        </div>

      </main>
    </Screen>
  );
}
