import { UserCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { valesApi, ValesError } from "@/vales/api";
import { Button, Card, Divider, EmptyState, Field, inputClass, NavBar, Screen, Spinner } from "@/vales/ui";

/** Lee el código del #c=… y limpia la barra para que no quede en el historial. */
function takeCode(): string {
  const m = /(?:^|[#&])c=([0-9A-Za-z]{20,64})/.exec(window.location.hash);
  if (m) {
    sessionStorage.setItem("vales:invite", m[1]);
    window.history.replaceState(null, "", window.location.pathname);
    return m[1];
  }
  return sessionStorage.getItem("vales:invite") ?? "";
}

export default function ValesActivar() {
  const navigate = useNavigate();
  const [code] = useState(takeCode);
  const [state, setState] = useState<"loading" | "invalid" | "owner" | "organizer">("loading");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!code) return setState("invalid");
    valesApi<{ valid: boolean; role: "owner" | "organizer" | null }>(`auth/invite/${code}`)
      .then((r) => setState(r.valid && r.role ? r.role : "invalid"))
      .catch(() => setState("invalid"));
  }, [code]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== repeat) return setError("Las contraseñas no coinciden.");
    setBusy(true);
    setError(null);
    try {
      await valesApi("auth/activate", { body: { code, name, username, password } });
      sessionStorage.removeItem("vales:invite");
      navigate("/vales", { replace: true });
    } catch (err) {
      setError(err instanceof ValesError ? err.message : "No se pudo crear la cuenta.");
      setBusy(false);
    }
  }

  if (state === "loading") return <Screen><NavBar /><Spinner /></Screen>;
  if (state === "invalid")
    return (
      <Screen>
        <NavBar />
        <EmptyState icon="⌛️" title="Esta invitación ya no sirve" body="Se usó o venció. Pide una nueva al administrador." />
      </Screen>
    );

  return (
    <Screen>
      <NavBar />
      <main className="mx-auto max-w-sm px-5 pb-20 pt-10">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[18px] bg-[#0071e3] text-white">
          <UserCheck className="h-7 w-7" />
        </div>
        <h1 className="text-center text-[30px] font-bold tracking-tight">Crea tu cuenta</h1>
        <p className="mt-1 text-center text-[15px] text-[#6e6e73]">
          {state === "owner" ? "Serás el administrador: invitas organizadores y manejas el catálogo." : "Podrás crear y manejar tus eventos de vales."}
        </p>
        <form onSubmit={submit} className="mt-7">
          <Card>
            <Field label="Tu nombre">
              <input autoFocus autoComplete="name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
            </Field>
            <Divider />
            <Field label="Usuario" hint="Letras, números, punto o guion. Con esto ingresas.">
              <input autoComplete="username" autoCapitalize="none" spellCheck={false} className={inputClass} value={username} onChange={(e) => setUsername(e.target.value.replace(/\s/g, "").toLowerCase())} maxLength={40} />
            </Field>
            <Divider />
            <Field label="Contraseña" hint="Al menos 8 caracteres.">
              <input type="password" autoComplete="new-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Divider />
            <Field label="Repite la contraseña">
              <input type="password" autoComplete="new-password" className={inputClass} value={repeat} onChange={(e) => setRepeat(e.target.value)} />
            </Field>
          </Card>
          {error && <div className="mt-3 rounded-2xl bg-[#ff3b30]/10 px-4 py-3 text-[15px] text-[#d70015]">{error}</div>}
          <Button type="submit" size="lg" className="mt-5 w-full" loading={busy} disabled={username.length < 3 || password.length < 8 || !repeat}>
            Crear cuenta
          </Button>
        </form>
      </main>
    </Screen>
  );
}
