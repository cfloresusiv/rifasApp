import { ChevronRight, Plus, Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { valesApi } from "@/vales/api";
import { loginPath, useSession, type ValesUser } from "@/vales/session";
import { Card, Divider, NavBar, Pill, Screen, Spinner, dateLabel } from "@/vales/ui";

type MyEvent = { id: string; name: string; type: string | null; eventDate: string | null; status: string; createdAt: string; owner: string | null; kids: number; delivered: number };

export default function ValesHome() {
  const { user, loading } = useSession();
  if (loading) return <Screen><NavBar /><Spinner /></Screen>;
  if (user) return <Dashboard user={user} />;
  // La presentación pública vive en la portada estática (index.html); aquí solo entra el organizador.
  return <Navigate to={loginPath()} replace />;
}

function Dashboard({ user }: { user: ValesUser }) {
  const [events, setEvents] = useState<MyEvent[] | null>(null);
  useEffect(() => {
    valesApi<{ events: MyEvent[] }>("admin/events")
      .then((r) => setEvents(r.events))
      .catch(() => setEvents([]));
  }, []);
  const first = (user.name ?? user.username).split(" ")[0];
  return (
    <Screen>
      <NavBar
        right={
          <Link to="/vales/ajustes" aria-label="Ajustes" className="rounded-full p-1.5 text-[#0071e3] active:opacity-50">
            <Settings className="h-[22px] w-[22px]" />
          </Link>
        }
      />
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-[13px] font-semibold uppercase tracking-wide text-[#6e6e73]">Hola, {first}</div>
            <h1 className="text-[34px] font-bold leading-[1.1] tracking-tight">Mis eventos</h1>
          </div>
          <Link
            to="/vales/nuevo"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0071e3] px-4 text-[15px] font-medium text-white active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" /> Nuevo
          </Link>
        </div>

        <Card className="mt-6">
          {events === null && <Spinner label="Cargando eventos…" />}
          {events?.length === 0 && (
            <div className="px-6 py-12 text-center">
              <div className="text-5xl">🍦</div>
              <div className="mt-3 text-[20px] font-semibold tracking-tight">Aún no hay eventos</div>
              <p className="mt-1 text-[15px] text-[#6e6e73]">Crea el primero en un minuto: qué se entrega y la lista del curso.</p>
            </div>
          )}
          {events?.map((e, i) => (
            <div key={e.id}>
              {i > 0 && <Divider />}
              <Link to={`/vales/e/${e.id}`} className="flex items-center gap-3 px-4 py-3.5 active:bg-black/[0.03]">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[17px]">{e.name}</div>
                  <div className="text-[13px] text-[#6e6e73]">
                    {[e.type, dateLabel(e.eventDate) || `creado el ${new Date(e.createdAt).toLocaleDateString("es-CL")}`, user.role === "owner" && e.owner ? `@${e.owner}` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[15px] font-semibold tabular-nums">
                    {e.delivered}
                    <span className="font-normal text-[#86868b]"> canjes</span>
                  </div>
                  {e.status === "closed" ? <Pill>Cerrado</Pill> : <div className="text-[12px] text-[#86868b]">{e.kids} niños</div>}
                </div>
                <ChevronRight className="h-5 w-5 text-[#c7c7cc]" />
              </Link>
            </div>
          ))}
        </Card>
      </main>
    </Screen>
  );
}
