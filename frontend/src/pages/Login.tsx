import { apiRequest } from "@/api/client";
import type { AuthUser } from "@/api/types";
import { useAuthStore } from "@/stores/auth";
import { ArrowLeft, KeyRound, Loader2, LogIn, LogOut } from "lucide-react";
import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

type LoginResponse = { token: string; user: AuthUser };

export default function Login() {
  const setAuth = useAuthStore((s) => s.setAuth);
  const logout = useAuthStore((s) => s.logout);
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus("loading");
    setError(null);

    try {
      const res = await apiRequest<LoginResponse>("/auth/login", {
        method: "POST",
        json: { email, password },
      });
      setAuth(res.token, res.user);
      setStatus("done");
      navigate("/admin", { replace: true });
    } catch (err: unknown) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      <div className="mx-auto max-w-md px-6 py-14">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-zinc-300 hover:text-zinc-50">
          <ArrowLeft className="h-4 w-4" />
          Volver
        </Link>

        <div className="mt-8 rounded-2xl bg-zinc-900/40 p-6 ring-1 ring-zinc-800 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950/40 ring-1 ring-zinc-800">
              <KeyRound className="h-5 w-5 text-emerald-300" />
            </div>
            <div>
              <div className="text-lg font-semibold">Acceso organizador</div>
              <div className="text-sm text-zinc-400">Token vía Sanctum (Bearer)</div>
            </div>
          </div>

          {token && user ? (
            <div className="mt-4 rounded-xl bg-emerald-500/10 p-4 text-sm text-emerald-200 ring-1 ring-emerald-500/20">
              <div>
                Sesión activa como <span className="font-medium">{user.name}</span>
              </div>
              <div className="mt-3 flex gap-2">
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
                >
                  Ir al panel
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setEmail("");
                    setPassword("");
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 ring-1 ring-zinc-800 hover:bg-zinc-800"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Cerrar sesión
                </button>
              </div>
            </div>
          ) : (
            <>
              {status === "error" && error ? (
                <div className="mt-4 rounded-xl bg-red-500/10 p-4 text-sm text-red-200 ring-1 ring-red-500/20">{error}</div>
              ) : null}

              <form onSubmit={onSubmit} className="mt-5 space-y-3">
                <label className="block">
                  <div className="text-xs text-zinc-400">Email</div>
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-zinc-950/40 px-3 py-2 text-sm text-zinc-50 ring-1 ring-zinc-800 outline-none focus:ring-emerald-500/30"
                    type="email"
                    required
                  />
                </label>
                <label className="block">
                  <div className="text-xs text-zinc-400">Clave</div>
                  <input
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    type="password"
                    className="mt-1 w-full rounded-xl bg-zinc-950/40 px-3 py-2 text-sm text-zinc-50 ring-1 ring-zinc-800 outline-none focus:ring-emerald-500/30"
                    required
                  />
                </label>
                <button
                  type="submit"
                  disabled={status === "loading"}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-300"
                >
                  {status === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                  Ingresar
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
