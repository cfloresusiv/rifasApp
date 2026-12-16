// Sesión del organizador (usuario y contraseña). La cookie es HttpOnly: el navegador la envía solo
// a /api/vales del mismo sitio, y aquí solo sabemos quién ingresó.
import { useCallback, useEffect, useState } from "react";
import { valesApi } from "@/vales/api";

export type ValesUser = { id: string; username: string; name: string | null; role: "owner" | "organizer" };

export function useSession() {
  const [user, setUser] = useState<ValesUser | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try {
      const r = await valesApi<{ user: ValesUser | null }>("auth/me");
      setUser(r.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  return { user, loading, refresh };
}

export async function logout() {
  await valesApi("auth/logout", { method: "POST", body: {} }).catch(() => undefined);
}

export const loginPath = (next = window.location.pathname) => `/vales/ingresar?next=${encodeURIComponent(next)}`;

/** Solo rutas internas del módulo, para que nadie use el login para redirigir a otro sitio. */
export const safeNext = (next: string | null) => (next && /^\/(vales|c)(\/|$)/.test(next) ? next : "/vales");

export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

export function canjeMessage(eventName: string, what: string, link: string) {
  return `Hola 👋 Para ${eventName} usaremos vales digitales. Cuando vayas a retirar ${what}, abre este link (o escanea el QR del mesón), elige a tu hijo o hija y muestra la pantalla verde a quien entrega:\n${link}\n\nNo hay que descargar nada ni registrarse.`;
}
