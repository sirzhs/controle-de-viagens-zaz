// @vitest-environment node

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { digest, withAcesso } from "./acesso";
import { consultarCompartilhamento } from "./compartilhamentos";
import { viagensApi, type ViagensDb } from "./viagens-store";

const owner = "test-owner";
const origin = "https://example.test";
const config = { ADMIN_CPF: "12345678900", ADMIN_PASSWORD: "senha-ficticia-123" };
const tripId = "f879d112-00ab-4b16-8477-8d118679332e";
const sharePath = `/api/viagens/${tripId}/compartilhamento`;
let sqlite: DatabaseSync;
let db: ViagensDb;

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  for (const filename of ["0000_viagens.sql", "0001_login.sql", "0003_compartilhamentos.sql"]) {
    sqlite.exec(readFileSync(new URL(`../../drizzle/${filename}`, import.meta.url), "utf8"));
  }
  db = {
    async all<T>(sql: string, ...args: string[]) {
      return sqlite.prepare(sql).all(...args) as T[];
    },
    async run(sql, ...args) {
      return Number(sqlite.prepare(sql).run(...args).changes);
    },
  };
});

afterEach(() => sqlite.close());

const request = (path: string, options?: RequestInit) => new Request(origin + path, options);
const protectedApi = (req: Request, credentials = config) =>
  withAcesso(
    req,
    db,
    owner,
    credentials,
    () => viagensApi(req, db, owner, true),
    null,
    false,
    true,
  );

function login(
  input: unknown = { cpf: config.ADMIN_CPF, senha: config.ADMIN_PASSWORD },
  ip = "192.0.2.1",
) {
  return protectedApi(
    request("/api/acesso", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify(input),
    }),
  );
}

async function adminCookie() {
  const response = await login();
  expect(response.status).toBe(200);
  const value = response.headers.get("Set-Cookie")!;
  expect(value).toMatch(
    /^__Host-viagens_sessao=[a-f0-9]{64}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=3600; Secure$/,
  );
  return value.split(";")[0]!;
}

describe("acesso administrativo", () => {
  it("rejeita o perfil de consulta, inclusive quando existe uma sessão gravada", async () => {
    expect(
      (await login({ cpf: config.ADMIN_CPF, senha: config.ADMIN_PASSWORD, papel: "consulta" }))
        .status,
    ).toBe(403);
    const token = "a".repeat(64);
    await db.run(
      "INSERT INTO viagem_sessions VALUES (?, ?, 'consulta', ?)",
      await digest(
        JSON.stringify(["viagens-session-v2", token, config.ADMIN_CPF, config.ADMIN_PASSWORD]),
      ),
      owner,
      String(Date.now() + 60_000),
    );
    const headers = { Cookie: `__Host-viagens_sessao=${token}` };
    expect((await protectedApi(request("/api/viagens", { headers }))).status).toBe(401);
    expect((await protectedApi(request(sharePath, { method: "POST", headers }))).status).toBe(401);
  });

  it("grava a expiração da sessão administrativa para uma hora após o login", async () => {
    const inicio = Date.now();
    await adminCookie();
    const fim = Date.now();
    const [sessao] = await db.all<{ expires_at: number }>(
      "SELECT expires_at FROM viagem_sessions WHERE owner_id = ? AND role = 'admin'",
      owner,
    );
    expect(sessao?.expires_at).toBeGreaterThanOrEqual(inicio + 3_600_000);
    expect(sessao?.expires_at).toBeLessThanOrEqual(fim + 3_600_000);
  });

  it("encerra sessões ao sair, expirar ou trocar a senha", async () => {
    const headers = { Cookie: await adminCookie() };
    expect((await protectedApi(request("/api/viagens", { headers }))).status).toBe(200);
    expect(
      (
        await protectedApi(request("/api/viagens", { headers }), {
          ...config,
          ADMIN_PASSWORD: "outra-senha-ficticia-456",
        })
      ).status,
    ).toBe(401);
    expect((await protectedApi(request("/api/acesso", { method: "DELETE", headers }))).status).toBe(
      200,
    );
    expect((await protectedApi(request("/api/viagens", { headers }))).status).toBe(401);
    const activeHeaders = { Cookie: await adminCookie() };
    await db.run("UPDATE viagem_sessions SET expires_at = 0");
    expect((await protectedApi(request("/api/viagens", { headers: activeHeaders }))).status).toBe(
      401,
    );
  });

  it("limita tentativas concorrentes por IP e tentativas distribuídas", async () => {
    const invalid = { cpf: config.ADMIN_CPF, senha: "senha-errada" };
    const responses = await Promise.all(Array.from({ length: 7 }, () => login(invalid)));
    expect(responses.map((response) => response.status).sort()).toEqual([
      401, 401, 401, 401, 401, 401, 429,
    ]);
    const limited = responses.find((response) => response.status === 429)!;
    expect(Number(limited.headers.get("Retry-After"))).toBeGreaterThan(0);
    for (let i = 2; i <= 25; i++) {
      expect((await login(invalid, `192.0.2.${i}`)).status).toBe(401);
    }
    expect((await login(invalid, "192.0.2.26")).status).toBe(429);
    await db.run("UPDATE viagem_login_attempts SET started_at = 0");
    expect((await login(invalid)).status).toBe(401);
  });

  it("bloqueia mutações de outra origem e limita bytes sem depender de Content-Length", async () => {
    const headers = { Cookie: await adminCookie(), "Content-Type": "application/json" };
    expect(
      (
        await protectedApi(
          request(sharePath, {
            method: "POST",
            headers: { ...headers, Origin: "https://outro.example.test" },
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await protectedApi(
          request("/api/acesso", {
            method: "POST",
            headers,
            body: JSON.stringify({ cpf: "é".repeat(600) }),
          }),
        )
      ).status,
    ).toBe(413);
    expect(
      (
        await protectedApi(
          request("/api/viagens", {
            method: "POST",
            headers,
            body: JSON.stringify({ mc: "é".repeat(17000) }),
          }),
        )
      ).status,
    ).toBe(413);
    expect(
      (
        await protectedApi(
          request("/api/acesso/configurar", {
            method: "POST",
            headers,
            body: JSON.stringify({ admin: "outra-senha-ficticia-456" }),
          }),
        )
      ).status,
    ).toBe(403);
  });

  it("compartilha apenas os campos públicos e revoga ou expira o link", async () => {
    await db.run(
      "INSERT INTO viagens VALUES (?, ?, ?, ?, ?, ?)",
      tripId,
      owner,
      "2026-11-10",
      JSON.stringify({
        mc: "MC fictício",
        via_uf: "AM",
        trecho: ["PA"],
        status_viagem: "Em viagem",
        motorista_cpf: "dado privado",
      }),
      "2026-11-10",
      "2026-11-10",
    );
    const headers = { Cookie: await adminCookie() };
    const generate = async () => {
      const response = await protectedApi(request(sharePath, { method: "POST", headers }));
      expect(response.status).toBe(201);
      return (await response.json()).token as string;
    };
    const read = (token: string, method = "GET") =>
      consultarCompartilhamento(
        request("/api/compartilhamento", { method, headers: { "X-Viagem-Token": token } }),
        db,
        owner,
      );
    const token = await generate();
    expect(await (await read(token)).json()).toEqual({
      mc: "MC fictício",
      data: "2026-11-10",
      via_uf: "AM",
      trecho: ["PA"],
      status_viagem: "Em viagem",
      modal: null, prazo_dias: null, inicio_em: null, conclusao_em: null, fuso_horario: null,
    });
    expect((await read(token, "DELETE")).status).toBe(405);
    await db.run("UPDATE viagem_compartilhamentos SET expires_at = '2000-01-01'");
    expect((await read(token)).status).toBe(404);
    const fresh = await generate();
    expect((await protectedApi(request(sharePath, { method: "DELETE", headers }))).status).toBe(
      204,
    );
    expect((await read(fresh)).status).toBe(404);
  });
});
