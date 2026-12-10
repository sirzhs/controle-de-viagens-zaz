// @vitest-environment node

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { adminDocumento, withAcesso } from "./acesso";
import { documentoValido, type Permissao } from "./equipe";
import { equipeApi } from "./equipe-store";
import { analisarCsv } from "./usuarios-client";
import { emptyViagem } from "./viagens";
import { viagensApi, type ViagensDb } from "./viagens-store";

const owner = "test-team";
const origin = "https://team.test";
const config = {
  ADMIN_CNPJ: "15597216000234",
  ADMIN_CPF: "12345678900",
  ADMIN_PASSWORD: "senha-ficticia-admin-123",
  EQUIPE_PEPPER: "segredo-exclusivo-dos-testes",
};
const user = { nome: "Pessoa fictícia", documento: "52998224725" };
const password = "senha-ficticia-equipe-123";
let sqlite: DatabaseSync;
let db: ViagensDb;

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  for (const file of ["0000_viagens", "0001_login", "0003_compartilhamentos", "0004_equipe"]) {
    sqlite.exec(readFileSync(new URL(`../../drizzle/${file}.sql`, import.meta.url), "utf8"));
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

function call(path: string, method = "GET", body?: unknown, cookie = "") {
  const request = new Request(origin + path, {
    method,
    headers: {
      Cookie: cookie,
      "CF-Connecting-IP": "192.0.2.1",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return withAcesso(
    request,
    db,
    owner,
    config,
    ({ papel, permissoes, ator }) =>
      path.startsWith("/api/usuarios")
        ? equipeApi(
            request,
            db,
            owner,
            papel === "admin",
            adminDocumento(config),
            config.EQUIPE_PEPPER,
          )
        : viagensApi(request, db, owner, papel === "admin", permissoes, ator),
    null,
    false,
    true,
  );
}
async function login(documento = user.documento, senha = password) {
  const response = await call("/api/acesso", "POST", { documento, senha });
  expect(response.status).toBe(200);
  return response.headers.get("Set-Cookie")!.split(";")[0]!;
}
async function setup(permissoes: Permissao[] = []) {
  const admin = await login(config.ADMIN_CNPJ, config.ADMIN_PASSWORD);
  expect((await call("/api/usuarios", "POST", user, admin)).status).toBe(201);
  expect(
    (
      await call(
        "/api/usuarios",
        "PATCH",
        { ...user, ativo: true, permissoes, senha: password },
        admin,
      )
    ).status,
  ).toBe(200);
  return { admin, team: await login() };
}
async function edit(admin: string, values: object) {
  return call("/api/usuarios", "PATCH", { ...user, ativo: true, permissoes: [], ...values }, admin);
}

describe("usuários e permissões", () => {
  it("valida documentos e importa CSV sem sobrescrever existentes", async () => {
    expect(documentoValido(config.ADMIN_CNPJ)).toBe(config.ADMIN_CNPJ);
    expect(documentoValido(user.documento)).toBe(user.documento);
    expect(documentoValido("52998224724")).toBeNull();
    expect(documentoValido("12.ABC.345/01DE-35")).toBe("12ABC34501DE35");
    const preview = analisarCsv(
      'nome;documento\n"Equipe, Norte";52998224725\nRepetido;52998224725\nInválido;00000000000',
      [],
    );
    expect(preview.rows).toEqual([{ nome: "Equipe, Norte", documento: user.documento }]);
    expect(preview.ignorados).toBe(1);
    expect(preview.invalidas).toEqual([4]);
    const admin = await login(config.ADMIN_CNPJ, config.ADMIN_PASSWORD);
    const data = [user, user, { nome: "Empresa fictícia", documento: "12ABC34501DE35" }];
    const results = await Promise.all([
      call("/api/usuarios/importar", "POST", data, admin),
      call("/api/usuarios/importar", "POST", data, admin),
    ]);
    const totals = await Promise.all(results.map((r) => r.json()));
    expect(totals.reduce((sum, value) => sum + value.incluidos, 0)).toBe(2);
    expect(
      (await call("/api/usuarios/importar", "POST", [{ ...user, nome: "Nome sobrescrito" }], admin))
        .status,
    ).toBe(200);
    const users = await (await call("/api/usuarios", "GET", undefined, admin)).json();
    expect(users).toHaveLength(2);
    expect(users.find((u: { documento: string }) => u.documento === user.documento)).toMatchObject({
      nome: user.nome,
      ativo: false,
      permissoes: [],
      temSenha: false,
    });
    expect(
      (await call("/api/acesso", "POST", { documento: user.documento, senha: password })).status,
    ).toBe(401);
  });

  it("exige senha para ativação e protege o CNPJ administrador", async () => {
    const admin = await login(config.ADMIN_CNPJ, config.ADMIN_PASSWORD);
    expect(
      (
        await call(
          "/api/usuarios",
          "POST",
          { nome: "Administrador", documento: config.ADMIN_CNPJ },
          admin,
        )
      ).status,
    ).toBe(400);
    expect((await call("/api/usuarios", "POST", user, admin)).status).toBe(201);
    expect((await edit(admin, {})).status).toBe(400);
    expect((await edit(admin, { senha: "1234" })).status).toBe(400);
    expect((await edit(admin, { permissoes: ["administrar"], senha: password })).status).toBe(400);
    expect(
      (
        await call("/api/acesso", "POST", {
          documento: config.ADMIN_CPF,
          senha: config.ADMIN_PASSWORD,
        })
      ).status,
    ).toBe(401);
    const users = await (await call("/api/usuarios", "GET", undefined, admin)).json();
    expect(JSON.stringify(users)).not.toMatch(/senha_hash|salt|segredo/);
  });

  it("nega privilégios por padrão e aplica permissões no servidor a cada operação", async () => {
    const { admin, team } = await setup();
    expect((await call("/api/usuarios", "GET", undefined, team)).status).toBe(403);
    expect(
      (
        await call(
          "/api/usuarios",
          "PATCH",
          { ...user, ativo: true, permissoes: ["visualizar"] },
          team,
        )
      ).status,
    ).toBe(403);
    expect((await call("/api/viagens", "GET", undefined, team)).status).toBe(403);
    const form = {
      ...emptyViagem(),
      data: "2026-11-10",
      mc: "MC-TESTE",
      via_uf: "AM",
      motorista_nome: "Nome",
      motorista_cpf: user.documento,
    };
    expect((await call("/api/viagens", "POST", form, team)).status).toBe(403);
    expect((await edit(admin, { permissoes: ["cadastrar"] })).status).toBe(200);
    expect((await call("/api/viagens", "POST", { ...form, prazo_dias: 10 }, team)).status).toBe(403);
    expect((await call("/api/viagens", "POST", { ...form, status_viagem: "Finalizado" }, team)).status).toBe(403);
    const created = await call("/api/viagens", "POST", form, team);
    expect(created.status).toBe(201);
    const { id } = await created.json();
    expect((await call("/api/viagens/" + id, "GET", undefined, team)).status).toBe(403);
    expect((await edit(admin, { permissoes: ["visualizar", "atualizar_status"] })).status).toBe(
      200,
    );
    expect((await call("/api/viagens/" + id, "GET", undefined, team)).status).toBe(200);
    const view = await (await call("/api/viagens/" + id, "GET", undefined, team)).json();
    expect(view.motorista_cpf).toContain("*");
    expect(
      (await call("/api/viagens/" + id, "PATCH", { status_viagem: "Finalizado" }, team)).status,
    ).toBe(200);
    expect((await call("/api/viagens/" + id, "PUT", form, team)).status).toBe(403);
    expect((await call("/api/viagens/" + id, "DELETE", undefined, team)).status).toBe(403);
    expect(
      (await call("/api/viagens/" + id + "/compartilhamento", "POST", undefined, team)).status,
    ).toBe(403);
    expect((await edit(admin, { permissoes: [] })).status).toBe(200);
    expect(
      (await call("/api/viagens/" + id, "PATCH", { status_viagem: "Em viagem" }, team)).status,
    ).toBe(403);
    expect((await call("/api/viagens", "POST", form, admin)).status).toBe(201);
  });

  it("permite editar a rota com autorização e preserva os dados do acompanhamento", async () => {
    const { admin, team } = await setup(["visualizar"]);
    const form = { ...emptyViagem(), mc: "ROTA-TESTE", via_uf: "AM", motorista_cpf: user.documento, prazo_dias: 5 };
    const { id } = await (await call("/api/viagens", "POST", form, admin)).json();
    const path = "/api/viagens/" + id;
    const original = await (await call(path, "GET", undefined, team)).json();
    const alteracao = { ...form, motorista_cpf: undefined, trecho: ["PA"], versao: original.updated_at };
    expect((await call(path, "PUT", alteracao, team)).status).toBe(403);
    expect((await edit(admin, { permissoes: ["editar_rota"] })).status).toBe(400);
    expect((await edit(admin, { permissoes: ["visualizar", "editar_rota"] })).status).toBe(200);
    expect((await call(path, "PUT", { ...alteracao, versao: undefined }, team)).status).toBe(409);
    expect((await call(path, "PUT", { ...alteracao, prazo_dias: 6 }, team)).status).toBe(403);
    expect((await call(path, "PUT", { ...alteracao, status_viagem: "Em viagem" }, team)).status).toBe(403);
    expect((await call(path, "PUT", { ...alteracao, motorista_cpf: user.documento }, team)).status).toBe(403);
    expect((await call(path, "PATCH", { status_viagem: "Em viagem" }, team)).status).toBe(403);
    expect((await call(path, "PUT", alteracao, team)).status).toBe(200);
    const saved = await (await call(path, "GET", undefined, admin)).json();
    expect(saved.auditoria.at(-1).ator.nome).toBe(user.nome);
    expect(saved.auditoria.at(-1).ator.id).not.toContain(user.documento);
    expect(saved).toMatchObject({ trecho: ["PA"], status_viagem: "Aguardando", prazo_dias: 5, motorista_cpf: user.documento });
  });

  it("aceita senha com oito caracteres e rejeita uma com sete", async () => {
    const { admin } = await setup();
    expect((await edit(admin, { senha: "a123456" })).status).toBe(400);
    expect((await edit(admin, { senha: "a1234567" })).status).toBe(200);
    expect(await login(user.documento, "a1234567")).toBeTruthy();
  });

  it("revoga sessões após desativação, reativação, troca de senha ou expiração", async () => {
    const { admin, team } = await setup(["visualizar"]);
    expect((await edit(admin, { ativo: false })).status).toBe(200);
    expect((await call("/api/viagens", "GET", undefined, team)).status).toBe(401);
    expect((await edit(admin, { ativo: true, permissoes: ["visualizar"] })).status).toBe(200);
    expect((await call("/api/viagens", "GET", undefined, team)).status).toBe(401);
    const fresh = await login();
    expect(
      (await edit(admin, { senha: "outra-senha-ficticia-456", permissoes: ["visualizar"] })).status,
    ).toBe(200);
    expect((await call("/api/viagens", "GET", undefined, fresh)).status).toBe(401);
    const last = await login(user.documento, "outra-senha-ficticia-456");
    await db.run("UPDATE viagem_equipe_sessoes SET expires_at = 0");
    expect((await call("/api/viagens", "GET", undefined, last)).status).toBe(401);
  });
});
