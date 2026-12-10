// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import { viagensApi, type ViagensDb } from "./viagens-store";
import { emptyViagem } from "./viagens";
import type { Permissao } from "./equipe";
import type { AtorAuditoria } from "./auditoria";
const bancos: DatabaseSync[] = [];
afterEach(() => bancos.splice(0).forEach((d) => d.close()));
async function setup() {
  const sql = new DatabaseSync(":memory:");
  bancos.push(sql);
  sql.exec(readFileSync(new URL("../../drizzle/0000_viagens.sql", import.meta.url), "utf8"));
  const db: ViagensDb = {
    async all<T>(s: string, ...v: string[]) {
      return sql.prepare(s).all(...v) as T[];
    },
    async run(s, ...v) {
      return Number(sql.prepare(s).run(...v).changes);
    },
  };
  const ator: AtorAuditoria = { id: "usuario-1", nome: "Operadora de teste", papel: "equipe" };
  const call = (
    path: string,
    method = "GET",
    body?: unknown,
    admin = true,
    perms: Permissao[] = ["visualizar", "atualizar_status"],
    origin = "https://test.invalid",
    owner = "zaz",
  ) =>
    viagensApi(
      new Request("https://test.invalid/api/viagens" + path, {
        method,
        headers: { "Content-Type": "application/json", Origin: origin },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      db,
      owner,
      admin,
      perms,
      admin ? { id: "administracao", nome: "Administração", papel: "admin" } : ator,
    );
  const created = await call("", "POST", {
    ...emptyViagem(),
    mc: "123",
    via_uf: "AM",
    motorista_cpf: "52998224725",
  });
  const { id } = await created.json();
  return { sql, db, call, id, path: "/" + id };
}
it("registra, resolve e reabre com autoria, justificativa e repetição sem duplicar", async () => {
  const { call, path } = await setup();
  const nova = {
    acao: "criar",
    operacao_id: crypto.randomUUID(),
    tipo: "Avaria",
    descricao: "Carga avariada no desembarque",
    responsavel: "Equipe Manaus",
    prazo: "2026-12-10",
    ator: { nome: "Forjado" },
  };
  expect((await call(path + "/ocorrencias", "POST", nova, false)).status).toBe(200);
  expect((await call(path + "/ocorrencias", "POST", nova, false)).status).toBe(200);
  let trip = await (await call(path)).json();
  expect(trip.ocorrencias).toHaveLength(1);
  expect(trip.auditoria).toHaveLength(2);
  expect(trip.auditoria.at(-1).ator.nome).toBe("Operadora de teste");
  const id = trip.ocorrencias[0].id;
  expect(
    (
      await call(
        path + "/ocorrencias",
        "POST",
        { acao: "resolver", id, operacao_id: crypto.randomUUID(), resolucao: "" },
        false,
      )
    ).status,
  ).toBe(400);
  const resolver = {
    acao: "resolver",
    id,
    operacao_id: crypto.randomUUID(),
    resolucao: "Conferência e reparo concluídos",
  };
  expect((await call(path + "/ocorrencias", "POST", resolver, false)).status).toBe(200);
  expect(
    (
      await call(
        path + "/ocorrencias",
        "POST",
        { acao: "reabrir", id, operacao_id: crypto.randomUUID(), motivo: "Nova avaria localizada" },
        false,
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await call(path + "/ocorrencias", "POST", {
        acao: "reabrir",
        id,
        operacao_id: crypto.randomUUID(),
        motivo: "Nova avaria localizada",
      })
    ).status,
  ).toBe(200);
  trip = await (await call(path)).json();
  expect(trip.ocorrencias[0].resolvida_em).toBeNull();
  expect(JSON.stringify(trip.auditoria)).toContain(resolver.resolucao);
  expect(trip.motorista_cpf).toBe("52998224725");
});
it("protege origem, escopo, permissões e leitura do histórico", async () => {
  const { call, path } = await setup();
  const nova = {
    acao: "criar",
    operacao_id: crypto.randomUUID(),
    tipo: "Operacional",
    descricao: "Problema na operação",
    responsavel: "Base Manaus",
    prazo: "2026-12-10",
  };
  expect((await call(path + "/ocorrencias", "POST", nova, false, ["visualizar"])).status).toBe(403);
  expect(
    (await call(path + "/ocorrencias", "POST", nova, true, [], "https://evil.invalid")).status,
  ).toBe(403);
  expect(
    (await call(path + "/ocorrencias", "POST", nova, true, [], "https://test.invalid", "outro"))
      .status,
  ).toBe(404);
  const equipe = await (await call(path, "GET", undefined, false)).json();
  expect(equipe.auditoria).toBeUndefined();
  expect(equipe.motorista_cpf).toContain("*");
  const lista = await (await call("")).json();
  expect(lista[0].auditoria).toBeUndefined();
});
it("registra antes e depois sem expor CPF nem aceitar histórico forjado", async () => {
  const { call, path } = await setup();
  let trip = await (await call(path)).json();
  const form = {
    ...emptyViagem(),
    mc: "123",
    via_uf: "AM",
    base: "Base de teste",
    motorista_cpf: "11144477735",
    versao: trip.updated_at,
    auditoria: [{ ator: { nome: "Forjado" } }],
  };
  expect((await call(path, "PUT", form)).status).toBe(200);
  trip = await (await call(path)).json();
  const ultimo = trip.auditoria.at(-1);
  expect(ultimo.alteracoes).toContainEqual({ campo: "base", antes: "—", depois: "Base de teste" });
  expect(JSON.stringify(trip.auditoria)).not.toContain("52998224725");
  expect(JSON.stringify(trip.auditoria)).not.toContain("11144477735");
  expect(JSON.stringify(trip.auditoria)).not.toContain("Forjado");
});
it("recusa gravação concorrente sem acrescentar ocorrência ou histórico parcial", async () => {
  const { db, path, id, sql } = await setup();
  const original = sql.prepare("SELECT registro FROM viagens WHERE id=?").get(id)?.["registro"];
  const concorrente: ViagensDb = { ...db, run: async () => 0 };
  const r = await viagensApi(
    new Request("https://test.invalid/api/viagens" + path + "/ocorrencias", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        acao: "criar",
        operacao_id: crypto.randomUUID(),
        tipo: "Outro",
        descricao: "Teste de concorrência",
        responsavel: "Equipe",
        prazo: "2026-12-10",
      }),
    }),
    concorrente,
    "zaz",
    true,
  );
  expect(r.status).toBe(409);
  expect(sql.prepare("SELECT registro FROM viagens WHERE id=?").get(id)?.["registro"]).toBe(
    original,
  );
});
