import { useAuthStore } from "@/stores/auth";

const defaultBaseUrl = "http://localhost:8000/api/v1";

export async function apiRequest<T>(
  path: string,
  init: RequestInit & { json?: unknown } = {},
): Promise<T> {
  const baseUrl = import.meta.env.VITE_API_BASE_URL ?? defaultBaseUrl;
  const token = useAuthStore.getState().token;

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init.json ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(init.headers ? (init.headers as Record<string, string>) : {}),
  };

  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers,
    body: init.json ? JSON.stringify(init.json) : init.body,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `HTTP ${res.status}`);
  }

  return (await res.json()) as T;
}
