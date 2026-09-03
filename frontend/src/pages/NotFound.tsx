import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
        <div className="text-6xl font-semibold tracking-tight text-zinc-100">404</div>
        <div className="mt-3 text-sm text-zinc-400">La página que buscas no existe.</div>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-sm text-zinc-200 ring-1 ring-zinc-800 hover:bg-zinc-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
