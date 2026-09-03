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

function RequireAuth() {
  const token = useAuthStore((s) => s.token);
  if (!token) return <Navigate to="/login" replace />;
  return <Outlet />;
}

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/r/:slug" element={<RafflePublic />} />
        <Route path="/r/:slug/checkout" element={<Checkout />} />
        <Route path="/login" element={<Login />} />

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
