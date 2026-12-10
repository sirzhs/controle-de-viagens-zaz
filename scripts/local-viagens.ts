import { adminDocumento, getAcessoDireto, withAcesso } from "../src/lib/acesso.ts";
import { mkdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { Plugin, Connect } from "vite";
import { consultaCompartilhadaPath, consultarCompartilhamento } from "../src/lib/compartilhamentos.ts";
import { backupApi, backupMaxBytes } from "../src/lib/backup-store.ts";
import { equipeApi } from "../src/lib/equipe-store.ts";
import { viagensApi, type ViagensDb } from "../src/lib/viagens-store.ts";

export function localViagens(): Plugin {
  function attach(middlewares: Connect.Server) {
    mkdirSync(".data", { recursive: true, mode: 0o700 });
    const sqlite = new DatabaseSync(".data/viagens.sqlite");
    sqlite.exec(readFileSync(new URL("../drizzle/0000_viagens.sql", import.meta.url), "utf8"));
    sqlite.exec(readFileSync(new URL("../drizzle/0001_login.sql", import.meta.url), "utf8"));
    sqlite.exec(readFileSync(new URL("../drizzle/0002_acesso_direto.sql", import.meta.url), "utf8"));
    sqlite.exec(readFileSync(new URL("../drizzle/0003_compartilhamentos.sql", import.meta.url), "utf8"));
    sqlite.exec(readFileSync(new URL("../drizzle/0004_equipe.sql", import.meta.url), "utf8"));
    sqlite.exec(readFileSync(new URL("../drizzle/0005_cadastros_base.sql", import.meta.url), "utf8"));
    const db: ViagensDb = {
      async batch(operations) {
        sqlite.exec("BEGIN IMMEDIATE");
        try {
          for (const { sql, values } of operations) sqlite.prepare(sql).run(...values);
          sqlite.exec("COMMIT");
        } catch (error) {
          sqlite.exec("ROLLBACK");
          throw error;
        }
      },
      async all<T>(sql: string, ...values: string[]) {
        return sqlite.prepare(sql).all(...values) as T[];
      },
      async run(sql, ...values) {
        return Number(sqlite.prepare(sql).run(...values).changes);
      },
    };

    middlewares.use(async (req, res, next) => {
      if (!req.url?.startsWith("/api/")) return next();
      const limit = req.url.startsWith("/api/backup/") ? backupMaxBytes + 1024 : 65_536;
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > limit) {
          res.writeHead(413, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ erro: "Cadastro excede o tamanho permitido." }));
        }
        chunks.push(chunk);
      }
      const host = req.headers.host ?? "localhost";
      const origin = req.headers.origin;
      const scheme = origin?.startsWith("https:") ? "https:" : "http:";
      const headers = new Headers(req.headers as Record<string, string>);
      const request = new Request(`${scheme}//${host}${req.url}`, {
        method: req.method ?? "GET",
        headers,
        ...(size ? { body: Buffer.concat(chunks) } : {}),
      });
      let response;
      const { pathname } = new URL(request.url);
      if (pathname === consultaCompartilhadaPath) {
        response = await consultarCompartilhamento(request, db, "local");
      } else {
        const direct = await getAcessoDireto(db);
        const sessionOwner = direct ? "local:direto" : "local";
        response = await withAcesso(request, db, sessionOwner, process.env,
          ({ papel, permissoes, ator }) => pathname === "/api/backup" || pathname.startsWith("/api/backup/")
            ? backupApi(request, db, "local", papel === "admin", adminDocumento(process.env), sessionOwner)
            : pathname === "/api/usuarios" || pathname.startsWith("/api/usuarios/")
            ? equipeApi(request, db, sessionOwner, papel === "admin", adminDocumento(process.env), process.env["EQUIPE_PEPPER"])
            : viagensApi(request, db, "local", papel === "admin", permissoes, ator), direct, !direct);
      }
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
    });
  }

  return {
    name: "controle-viagens-local",
    configureServer(server) { attach(server.middlewares); },
    configurePreviewServer(server) { attach(server.middlewares); },
  };
}
