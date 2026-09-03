import { apiRequest } from "@/api/client";
import type { AuthUser } from "@/api/types";
import { useFetch } from "@/hooks/useFetch";
import { Loader2, Plus, UserPlus } from "lucide-react";
import { FormEvent, useState } from "react";

export default function AdminUsers() {
  const { status, data, error, run } = useFetch<{ users: AuthUser[] }>("/users");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "organizer" as AuthUser["role"] });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const inputClass =
    "mt-1 w-full rounded-xl bg-zinc-950/40 px-3 py-2 text-sm text-zinc-50 ring-1 ring-zinc-800 outline-none focus:ring-emerald-500/30";
  const cardClass = "rounded-2xl bg-zinc-900/40 p-5 ring-1 ring-zinc-800 backdrop-blur";

  async function createUser(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setActionError(null);
    try {
      await apiRequest("/users", { method: "POST", json: form });
      setShowForm(false);
      setForm({ name: "", email: "", password: "", role: "organizer" });
      run("/users");
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(user: AuthUser, role: AuthUser["role"]) {
    setActionError(null);
    try {
      await apiRequest(`/users/${user.id}/role`, { method: "PATCH", json: { role } });
      run("/users");
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Error");
    }
  }

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Usuarios</h1>
          <p className="mt-1 text-sm text-zinc-400">Gestiona organizadores y sus roles.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400"
        >
          {showForm ? <Plus className="h-4 w-4 rotate-45" /> : <UserPlus className="h-4 w-4" />}
          {showForm ? "Cerrar" : "Nuevo usuario"}
        </button>
      </div>

      {actionError ? (
        <div className="mt-4 rounded-xl bg-red-500/10 p-4 text-sm text-red-200 ring-1 ring-red-500/20">{actionError}</div>
      ) : null}

      {showForm ? (
        <form onSubmit={createUser} className={`${cardClass} mt-6 max-w-lg`}>
          <div className="grid gap-3">
            <label>
              <div className="text-xs text-zinc-400">Nombre</div>
              <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className={inputClass} required />
            </label>
            <label>
              <div className="text-xs text-zinc-400">Email</div>
              <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className={inputClass} required />
            </label>
            <label>
              <div className="text-xs text-zinc-400">Contraseña</div>
              <input type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} className={inputClass} required minLength={6} />
            </label>
            <label>
              <div className="text-xs text-zinc-400">Rol</div>
              <select value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as AuthUser["role"] }))} className={inputClass}>
                <option value="organizer">Organizador</option>
                <option value="admin">Administrador</option>
              </select>
            </label>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              Crear usuario
            </button>
          </div>
        </form>
      ) : null}

      {status === "error" ? (
        <div className="mt-6 rounded-2xl bg-red-500/10 p-5 text-sm text-red-200 ring-1 ring-red-500/20">{error}</div>
      ) : null}

      <div className={`${cardClass} mt-6`}>
        {status === "loading" ? (
          <div className="h-32 animate-pulse rounded-xl bg-zinc-900/50" />
        ) : (
          <ul className="divide-y divide-zinc-800">
            {data?.users.map((u) => (
              <li key={u.id} className="flex items-center justify-between py-3">
                <div>
                  <div className="text-sm font-medium text-zinc-100">{u.name}</div>
                  <div className="text-xs text-zinc-400">{u.email}</div>
                </div>
                <select
                  value={u.role}
                  onChange={(e) => changeRole(u, e.target.value as AuthUser["role"])}
                  className="rounded-lg bg-zinc-950/40 px-2 py-1 text-xs text-zinc-200 ring-1 ring-zinc-800 outline-none"
                >
                  <option value="organizer">Organizador</option>
                  <option value="admin">Administrador</option>
                </select>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
