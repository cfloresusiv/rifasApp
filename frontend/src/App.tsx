import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from "react-router-dom";
import Home from "@/pages/Home";
import RafflePublic from "@/pages/RafflePublic";
import Checkout from "@/pages/Checkout";
import Login from "@/pages/Login";
import NotFound from "@/pages/NotFound";
import AdminLayout from "@/components/admin/AdminLayout";
import AdminDashboard from "@/pages/admin/AdminDashboard";
import RaffleDetail from "@/pages/admin/RaffleDetail";
import RaffleForm from "@/pages/admin/RaffleForm";
import AdminUsers from "@/pages/admin/AdminUsers";
import { useAuthStore } from "@/stores/auth";
import { lazy, Suspense, type ReactNode } from "react";

// El módulo de vales se carga aparte: el vale del niño abre rápido en cualquier celular.
const ValesHome = lazy(() => import("@/pages/vales/ValesHome"));
const ValesCreate = lazy(() => import("@/pages/vales/ValesCreate"));
const ValesAdmin = lazy(() => import("@/pages/vales/ValesAdmin"));
const ValesMeson = lazy(() => import("@/pages/vales/ValesMeson"));
const ValesPrint = lazy(() => import("@/pages/vales/ValesPrint"));
const ValePublic = lazy(() => import("@/pages/vales/ValePublic"));
const ValesCanje = lazy(() => import("@/pages/vales/ValesCanje"));
const ValesCasa = lazy(() => import("@/pages/vales/ValesCasa"));
const ValesAfiche = lazy(() => import("@/pages/vales/ValesAfiche"));
const ValesIngresar = lazy(() => import("@/pages/vales/ValesIngresar"));
const ValesActivar = lazy(() => import("@/pages/vales/ValesActivar"));
const ValesAjustes = lazy(() => import("@/pages/vales/ValesAjustes"));

const vales = (node: ReactNode) => (
  <Suspense fallback={<div className="min-h-screen bg-[#f5f5f7]" />}>{node}</Suspense>
);

function RequireAuth() {
  const token = useAuthStore((s) => s.token);
  if (!token) return <Navigate to="/login" replace />;
  return <Outlet />;
}

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={vales(<ValesHome />)} />
        <Route path="/rifas" element={<Home />} />
        <Route path="/r/:slug" element={<RafflePublic />} />
        <Route path="/r/:slug/checkout" element={<Checkout />} />
        <Route path="/login" element={<Login />} />

        {/* Módulo de vales (USIV): tiene su propio ingreso (usuario y contraseña), aparte del login de rifas. */}
        <Route path="/vales" element={vales(<ValesHome />)} />
        <Route path="/vales/nuevo" element={vales(<ValesCreate />)} />
        <Route path="/vales/ingresar" element={vales(<ValesIngresar />)} />
        <Route path="/vales/activar" element={vales(<ValesActivar />)} />
        <Route path="/vales/ajustes" element={vales(<ValesAjustes />)} />
        <Route path="/vales/e/:id" element={vales(<ValesAdmin />)} />
        <Route path="/vales/e/:id/meson" element={vales(<ValesMeson />)} />
        <Route path="/vales/e/:id/imprimir" element={vales(<ValesPrint />)} />
        <Route path="/vales/e/:id/afiche" element={vales(<ValesAfiche />)} />
        <Route path="/v/:token" element={vales(<ValePublic />)} />
        <Route path="/c/:code" element={vales(<ValesCanje />)} />
        <Route path="/h/:token" element={vales(<ValesCasa />)} />

        <Route element={<RequireAuth />}>
          <Route path="/raffles/new" element={<RaffleForm />} />
          <Route path="/raffles/:id/edit" element={<RaffleForm />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboard />} />
            <Route path="raffles/:id" element={<RaffleDetail />} />
            <Route path="users" element={<AdminUsers />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Router>
  );
}
