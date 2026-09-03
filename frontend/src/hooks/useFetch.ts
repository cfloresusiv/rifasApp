import { apiRequest } from "@/api/client";
import { useCallback, useEffect, useRef, useState } from "react";

type FetchState<T> =
  | { status: "loading"; data: null; error: null }
  | { status: "ready"; data: T; error: null }
  | { status: "error"; data: null; error: string };

export function useFetch<T>(path: string | null, requestInit?: RequestInit & { json?: unknown }) {
  const [state, setState] = useState<FetchState<T>>({ status: "loading", data: null, error: null });
  const controllerRef = useRef<AbortController | null>(null);

  const run = useCallback(
    (p: string, init?: RequestInit & { json?: unknown }) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;

      setState({ status: "loading", data: null, error: null });

      apiRequest<T>(p, { ...init, signal: controller.signal })
        .then((data) => {
          if (!controller.signal.aborted) setState({ status: "ready", data, error: null });
        })
        .catch((e: unknown) => {
          if (controller.signal.aborted) return;
          if (e instanceof DOMException && e.name === "AbortError") return;
          setState({ status: "error", data: null, error: e instanceof Error ? e.message : "Error" });
        });

      return controller;
    },
    [],
  );

  useEffect(() => {
    if (path === null) {
      setState({ status: "loading", data: null, error: null });
      return;
    }
    const controller = run(path, requestInit);
    return () => controller.abort();
  }, [path, run, requestInit]);

  return { ...state, run };
}
