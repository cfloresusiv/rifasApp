import { LogOut, Plus, Trash2, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { valesApi, ValesError } from "@/vales/api";
import { loginPath, logout, useSession } from "@/vales/session";
import {
  Button,
  Card,
  CopyButton,
  Divider,
  Field,
  inputClass,
  LargeTitle,
  NavBar,
  Pill,
  Screen,
  SectionLabel,
  Spinner,
  WhatsAppButton,
  cx,
} from "@/vales/ui";

type Item = { id: string; name: string; emoji: string };
type Catalog = { products: Item[]; types: Item[] };
type UserRow = { id: string; username: string; name: string | null; role: "owner" | "organizer"; status: string; lastLoginAt: string | null };

export default function ValesAjustes() {
  const navigate = useNavigate();
  const { user, loading } = useSession();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [invite, setInvite] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pw, setPw] = useState({ current: "", next: "" });
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const isOwner = user?.role === "owner";

  const load = useCallback(async () => {
    setCatalog(await valesApi<Catalog>("admin/catalog"));
    if (isOwner) setUsers((await valesApi<{ users: UserRow[] }>("admin/users")).users);
  }, [isOwner]);

  useEffect(() => {
    if (user) load().catch(() => undefined);
  }, [user, load]);

  if (loading) return <Screen><NavBar back="/vales" /><Spinner /></Screen>;
  if (!user) return <Navigate to={loginPath()} replace />;

  async function run(label: string, fn: () => Promise<unknown>) {
    setBusy(label);
    try {
      await fn();
      await load();
    } catch (e) {
      alert(e instanceof ValesError ? e.message : "No se pudo completar.");
    } finally {
      setBusy(null);
    }
  }

  async function newInvite() {
    setBusy("invite");
    try {
      const r = await valesApi<{ code: string }>("admin/invites", { body: { role: "organizer" } });
      setInvite(`${window.location.origin}/vales/activar#c=${r.code}`);
    } finally {
      setBusy(null);
    }
  }

  async function changePassword() {
    setPwMsg(null);
    try {
      await valesApi("auth/password", { body: pw });
      setPw({ current: "", next: "" });
      setPwMsg({ ok: true, text: "Listo, tu contraseña cambió. Las otras sesiones se cerraron." });
    } catch (e) {
      setPwMsg({ ok: false, text: e instanceof ValesError ? e.message : "No se pudo cambiar." });
    }
  }

  return (
    <Screen>
      <NavBar back="/vales" />
      <main className="mx-auto max-w-xl px-5 pb-24 pt-6">
        <LargeTitle title="Ajustes" subtitle={`${user.name ?? user.username} · ${isOwner ? "Administrador" : "Organizador"}`} />

        {isOwner && (
          <>
            <SectionLabel>Organizadores</SectionLabel>
            <Card>
              {users.map((u, i) => (
                <div key={u.id}>
                  {i > 0 && <Divider />}
                  <div className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className={cx("truncate text-[17px]", u.status !== "active" && "text-[#86868b] line-through")}>{u.name ?? u.username}</div>
                      <div className="text-[13px] text-[#86868b]">
                        @{u.username}
                        {u.lastLoginAt ? ` · entró el ${new Date(u.lastLoginAt).toLocaleDateString("es-CL")}` : ""}
                      </div>
                    </div>
                    {u.role === "owner" ? (
                      <Pill tone="blue">Admin</Pill>
                    ) : (
                      <Button
                        size="sm"
                        variant={u.status === "active" ? "danger" : "secondary"}
                        loading={busy === u.id}
                        onClick={() => run(u.id, () => valesApi(`admin/users/${u.id}/status`, { body: { status: u.status === "active" ? "disabled" : "active" } }))}
                      >
                        {u.status === "active" ? "Desactivar" : "Activar"}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              <Divider />
              <button className="flex w-full items-center gap-2 px-4 py-3 text-[17px] text-[#0071e3]" onClick={newInvite} disabled={busy === "invite"}>
                <UserPlus className="h-5 w-5" /> Invitar organizador
              </button>
            </Card>
            {invite && (
              <Card className="mt-3 p-4">
                <div className="text-[17px] font-semibold">Invitación lista</div>
                <p className="mt-1 text-[15px] leading-snug text-[#6e6e73]">
                  Mándala a quien organizará. Sirve una sola vez y vence en 7 días; ahí elige su usuario y contraseña.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <WhatsAppButton
                    size="sm"
                    label="Enviar por WhatsApp"
                    text={`Hola 👋 Te invito a organizar eventos en Canjea USIV. Crea tu cuenta aquí (sirve una vez y vence en 7 días):\n${invite}`}
                  />
                  <CopyButton text={invite} label="Copiar link" />
                </div>
              </Card>
            )}

            <CatalogSection
              title="Alimentos y regalos"
              kind="product"
              items={catalog?.products ?? []}
              busy={busy}
              run={run}
              placeholder="Torta"
            />
            <CatalogSection
              title="Tipos de evento"
              kind="type"
              items={catalog?.types ?? []}
              busy={busy}
              run={run}
              placeholder="Día del niño"
            />
          </>
        )}

        <SectionLabel>Cambiar contraseña</SectionLabel>
        <Card>
          <Field label="Contraseña actual">
            <input type="password" autoComplete="current-password" className={inputClass} value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
          </Field>
          <Divider />
          <Field label="Nueva contraseña" hint="Al menos 8 caracteres.">
            <input type="password" autoComplete="new-password" className={inputClass} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
          </Field>
        </Card>
        {pwMsg && <div className={cx("mt-3 rounded-2xl px-4 py-3 text-[15px]", pwMsg.ok ? "bg-[#34c759]/12 text-[#248a3d]" : "bg-[#ff3b30]/10 text-[#d70015]")}>{pwMsg.text}</div>}
        <Button className="mt-3" variant="secondary" disabled={!pw.current || pw.next.length < 8} onClick={changePassword}>
          Cambiar contraseña
        </Button>

        <div className="mt-10 flex justify-center">
          <Button
            variant="danger"
            onClick={async () => {
              await logout();
              navigate("/vales", { replace: true });
            }}
          >
            <LogOut className="h-4 w-4" /> Salir
          </Button>
        </div>
      </main>
    </Screen>
  );
}

function CatalogSection({
  title,
  kind,
  items,
  busy,
  run,
  placeholder,
}: {
  title: string;
  kind: "product" | "type";
  items: Item[];
  busy: string | null;
  run: (label: string, fn: () => Promise<unknown>) => Promise<void>;
  placeholder: string;
}) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(kind === "product" ? "🎁" : "🎉");
  return (
    <>
      <SectionLabel>{title}</SectionLabel>
      <Card>
        {items.map((it, i) => (
          <div key={it.id}>
            {i > 0 && <Divider />}
            <div className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-8 text-center text-2xl">{it.emoji}</span>
              <span className="flex-1 text-[17px]">{it.name}</span>
              <button
                aria-label={`Quitar ${it.name}`}
                className="p-1.5 text-[#c7c7cc] hover:text-[#ff3b30]"
                disabled={busy === it.id}
                onClick={() => confirm(`¿Quitar "${it.name}" del catálogo? Los eventos ya creados no cambian.`) && run(it.id, () => valesApi(`admin/catalog/${it.id}/delete`, { body: {} }))}
              >
                <Trash2 className="h-[18px] w-[18px]" />
              </button>
            </div>
          </div>
        ))}
        {items.length > 0 && <Divider />}
        <form
          className="flex items-center gap-3 px-4 py-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            run(`add-${kind}`, () => valesApi("admin/catalog", { body: { kind, name, emoji } })).then(() => setName(""));
          }}
        >
          <input aria-label="Emoji" className="w-8 bg-transparent text-center text-2xl focus:outline-none" value={emoji} onChange={(e) => setEmoji(e.target.value.slice(0, 4))} />
          <input aria-label="Nombre" className={cx(inputClass, "flex-1")} placeholder={placeholder} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" size="sm" variant="plain" disabled={!name.trim()} loading={busy === `add-${kind}`}>
            <Plus className="h-4 w-4" /> Agregar
          </Button>
        </form>
      </Card>
    </>
  );
}
