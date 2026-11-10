import { withAcesso, type Credenciais } from "../src/lib/acesso.ts";
import { viagensApi, type ViagensDb } from "../src/lib/viagens-store.ts";
import { consultaCompartilhadaPath, consultarCompartilhamento } from "../src/lib/compartilhamentos.ts";
import assets from "./assets.generated.json";

interface D1Statement {
  bind(...values: string[]): D1Statement;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
interface Environment extends Credenciais {
  DB: { prepare(sql: string): D1Statement };
}

const owner = "controle-de-viagens-zaz";
const files: Record<string, { content: string; mime: string }> = assets;

export default {
  async fetch(request: Request, env: Environment): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/")) {
      const db: ViagensDb = {
        async all<T>(sql: string, ...values: string[]) {
          return (await env.DB.prepare(sql).bind(...values).all<T>()).results;
        },
        async run(sql, ...values) {
          return (await env.DB.prepare(sql).bind(...values).run()).meta.changes;
        },
      };
      if (pathname === consultaCompartilhadaPath) return consultarCompartilhamento(request, db, owner);
      return withAcesso(request, db, owner, env,
        (role) => viagensApi(request, db, owner, role === "admin"), null, false, true);
    }
    const file = Object.hasOwn(files, pathname) ? files[pathname] :
      pathname.startsWith("/assets/") ? undefined : files["/index.html"];
    if (!file) return new Response("Arquivo não encontrado.", { status: 404 });
    return new Response(file.content, {
      headers: {
        "Content-Type": file.mime,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex",
        "Referrer-Policy": "no-referrer",
      },
    });
  },
};
