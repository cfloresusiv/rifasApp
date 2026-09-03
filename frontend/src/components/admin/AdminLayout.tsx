import { useAuthStore } from "@/stores/auth";
import { Layers, LogOut, PlusCircle, Ticket, Users } from "lucide-react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm transition ${
    isActive ? "bg-emerald-500/15 text-emerald-100 ring-1 ring-emerald-500/20" : "text-zinc-300 hover:bg-zinc-900/60 hover:text-zinc-100"
  }`;

export default function AdminLayout() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      <header className="border-b border-zinc-800/60">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-6 py-4">
          <Link to="/admin" className="flex items-center gap-2 text-zinc-100">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 ring-1 ring-zinc-800">
              <Ticket className="h-5 w-5 text-emerald-300" />
            </div>
            <div className="text-sm leading-tight">
              <div className="font-semibold">Panel</div>
              <div className="text-xs text-zinc-400">Rifas</div>
            </div>
          </Link>

          <nav className="ml-6 flex items-center gap-1">
            <NavLink to="/admin" end className={navLinkClass}>
              <Layers className="h-4 w-4" />
              Rifas
            </NavLink>
            {user?.role === "admin" ? (
              <NavLink to="/admin/users" className={navLinkClass}>
                <Users className="h-4 w-4" />
                Usuarios
              </NavLink>
            ) : null}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <Link
              to="/raffles/new"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-3 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400"
            >
              <PlusCircle className="h-4 w-4" />
              Nueva rifa
            </Link>
            <div className="text-right text-xs leading-tight">
              <div className="text-zinc-100">{user?.name}</div>
              <div className="text-zinc-500">{user?.role === "admin" ? "Administrador" : "Organizador"}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate("/login", { replace: true });
              }}
              title="Cerrar sesión"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 text-zinc-300 ring-1 ring-zinc-800 transition hover:bg-zinc-800 hover:text-zinc-100"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}
