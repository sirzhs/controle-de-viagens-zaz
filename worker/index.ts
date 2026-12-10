import { adminDocumento, withAcesso, type Credenciais } from "../src/lib/acesso.ts";
import { viagensApi, type ViagensDb } from "../src/lib/viagens-store.ts";
import {
  consultaCompartilhadaPath,
  consultarCompartilhamento,
} from "../src/lib/compartilhamentos.ts";
import { equipeApi } from "../src/lib/equipe-store.ts";
import { backupApi } from "../src/lib/backup-store.ts";
import assets from "./assets.generated.json";

interface D1Statement {
  bind(...values: string[]): D1Statement;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
interface Environment extends Credenciais {
  DB: { prepare(sql: string): D1Statement; batch(statements: D1Statement[]): Promise<unknown> };
}

const owner = "controle-de-viagens-zaz";
const files: Record<string, { content: string; mime: string }> = assets;

const securityHeaders = {
  "Content-Security-Policy": [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join("; "),
  "Cross-Origin-Resource-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Referrer-Policy": "no-referrer",
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-Robots-Tag": "noindex",
};

async function handle(request: Request, env: Environment): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname.startsWith("/api/")) {
    const db: ViagensDb = {
      async batch(operations) {
        await env.DB.batch(operations.map(({ sql, values }) => env.DB.prepare(sql).bind(...values)));
      },
      async all<T>(sql: string, ...values: string[]) {
        return (
          await env.DB.prepare(sql)
            .bind(...values)
            .all<T>()
        ).results;
      },
      async run(sql, ...values) {
        return (
          await env.DB.prepare(sql)
            .bind(...values)
            .run()
        ).meta.changes;
      },
    };
    if (pathname === consultaCompartilhadaPath)
      return consultarCompartilhamento(request, db, owner);
    return withAcesso(
      request,
      db,
      owner,
      env,
      ({ papel, permissoes, ator }) => pathname === "/api/backup" || pathname.startsWith("/api/backup/")
        ? backupApi(request, db, owner, papel === "admin", adminDocumento(env))
        : pathname === "/api/usuarios" || pathname.startsWith("/api/usuarios/")
        ? equipeApi(request, db, owner, papel === "admin", adminDocumento(env), env.EQUIPE_PEPPER)
        : viagensApi(request, db, owner, papel === "admin", permissoes, ator),
      null,
      false,
      true,
    );
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const file = Object.hasOwn(files, pathname)
    ? files[pathname]
    : pathname.startsWith("/assets/")
      ? undefined
      : files["/index.html"];
  if (!file) return new Response("Arquivo não encontrado.", { status: 404 });
  const content = request.method === "HEAD" ? null
    : file.mime.startsWith("image/") ? Uint8Array.from(atob(file.content), (char) => char.charCodeAt(0))
    : file.content;
  return new Response(content, {
    headers: {
      "Content-Type": file.mime,
      "Cache-Control": "private, no-store",
    },
  });
}

export default {
  async fetch(request: Request, env: Environment): Promise<Response> {
    let response: Response;
    try {
      response = await handle(request, env);
    } catch {
      response = Response.json({ erro: "Não foi possível concluir a operação. Tente novamente." }, { status: 500 });
    }
    for (const [name, value] of Object.entries(securityHeaders)) response.headers.set(name, value);
    if (!response.headers.has("Cache-Control")) response.headers.set("Cache-Control", "no-store");
    return response;
  },
};
