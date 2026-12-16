import { Lock } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { valesApi, ValesError } from "@/vales/api";
import { safeNext } from "@/vales/session";
import { Button, Card, Divider, Field, inputClass, NavBar, Screen } from "@/vales/ui";

export default function ValesIngresar() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await valesApi("auth/login", { body: { username, password } });
      navigate(safeNext(params.get("next")), { replace: true });
    } catch (err) {
      setError(err instanceof ValesError ? err.message : "No se pudo ingresar.");
      setBusy(false);
    }
  }

  return (
    <Screen>
      <NavBar />
      <main className="mx-auto max-w-sm px-5 pb-20 pt-12">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[18px] bg-[#1d1d1f] text-white">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="text-center text-[30px] font-bold tracking-tight">Ingresar</h1>
        <p className="mt-1 text-center text-[15px] text-[#6e6e73]">Para organizadores de eventos.</p>
        <form onSubmit={submit} className="mt-7">
          <Card>
            <Field label="Usuario">
              <input autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} className={inputClass} value={username} onChange={(e) => setUsername(e.target.value)} />
            </Field>
            <Divider />
            <Field label="Contraseña">
              <input type="password" autoComplete="current-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          </Card>
          {error && <div className="mt-3 rounded-2xl bg-[#ff3b30]/10 px-4 py-3 text-[15px] text-[#d70015]">{error}</div>}
          <Button type="submit" size="lg" className="mt-5 w-full" loading={busy} disabled={!username.trim() || !password}>
            Ingresar
          </Button>
        </form>
        <p className="mt-6 text-center text-[13px] leading-snug text-[#86868b]">
          ¿No tienes cuenta? Pídele una invitación al administrador.
        </p>
      </main>
    </Screen>
  );
}
