// Cloudflare Pages Function: /api/vales/* → módulo de vales sobre D1.
import { handle, type Env } from "../../../server/vales/api.ts";

interface Ctx {
  request: Request;
  env: Env;
  params: { path?: string | string[] };
}

export const onRequest = async ({ request, env, params }: Ctx): Promise<Response> => {
  const raw = params.path ?? [];
  const path = Array.isArray(raw) ? raw : [raw];
  return handle(request, env, path);
};
