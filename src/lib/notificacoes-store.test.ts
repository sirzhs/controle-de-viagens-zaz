// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import { viagensApi, type ViagensDb } from "./viagens-store";
import { emptyViagem } from "./viagens";
import { versaoAvisos } from "./notificacoes";
import { correspondeAlerta } from "./viagens-painel";
import type { AtorAuditoria } from "./auditoria";
import type { Permissao } from "./equipe";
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
  const ator: AtorAuditoria = { id: "usuario-A", nome: "Pessoa A", papel: "equipe" };
  const call = (
    path: string,
    method = "GET",
    body?: unknown,
    autor = ator,
    permissoes: Permissao[] = ["visualizar"],
    owner = "zaz",
    origin = "https://test.invalid",
  ) =>
    viagensApi(
      new Request("https://test.invalid/api/viagens" + path, {
        method,
        headers: { "Content-Type": "application/json", Origin: origin },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      db,
      owner,
      autor.papel === "admin",
      permissoes,
      autor,
    );
  const created = await call(
    "",
    "POST",
    { ...emptyViagem(), mc: "123", via_uf: "AM" },
    { id: "administracao", nome: "Administração", papel: "admin" },
  );
  const { id } = await created.json();
  // Deixa a atualização operacional antiga para testar a preservação do alerta de 24 horas.
  sql
    .prepare(
      "UPDATE viagens SET updated_at=?,registro=json_set(registro,'$.status_viagem','Em viagem') WHERE id=?",
    )
    .run("2026-01-01T16:00:00.000Z", id);
  return { sql, db, ator, call, id, path: "/" + id };
}
it("salva tratamento por conta, sem alterar pendências, histórico ou atualização operacional", async () => {
  const { call, path, sql, id } = await setup();
  const original = await (await call(path)).json();
  const versao = versaoAvisos(original, new Date());
  const payload = { regra: "sem_atualizacao", versao, tratado: true, usuario: "usuario-B" };
  expect((await call(path + "/avisos", "POST", payload)).status).toBe(200);
  expect((await call(path + "/avisos", "POST", payload)).status).toBe(200);
  const a = await (await call(path)).json();
  expect(a.avisos_tratados).toHaveLength(1);
  expect(a.notificacoes).toBeUndefined();
  expect(a.updated_at).toBe(original.updated_at);
  expect(correspondeAlerta(a, "sem_atualizacao", new Date())).toBe(true);
  const b = await (
    await call(path, "GET", undefined, { id: "usuario-B", nome: "Pessoa B", papel: "equipe" })
  ).json();
  expect(b.avisos_tratados).toEqual([]);
  const stored = JSON.parse(
    String(sql.prepare("SELECT registro FROM viagens WHERE id=?").get(id)?.["registro"]),
  );
  expect(stored.notificacoes).toHaveLength(1);
  expect(stored.notificacoes[0].usuario).toBe("usuario-A");
  expect(stored.auditoria).toHaveLength(1);
  const lista = await (await call("")).json();
  expect(lista[0].avisos_tratados).toHaveLength(1);
  expect(lista[0].notificacoes).toBeUndefined();
  expect((await call(path + "/avisos", "POST", { ...payload, tratado: false })).status).toBe(200);
  expect((await (await call(path)).json()).avisos_tratados).toEqual([]);
});
it("protege permissões, origem, escopo e avisos desatualizados", async () => {
  const { call, path, ator } = await setup();
  const v = await (await call(path)).json();
  const body = { regra: "ciot", versao: versaoAvisos(v, new Date()), tratado: true };
  expect((await call(path + "/avisos", "POST", body, ator, [])).status).toBe(403);
  expect(
    (
      await call(
        path + "/avisos",
        "POST",
        body,
        ator,
        ["visualizar"],
        "zaz",
        "https://evil.invalid",
      )
    ).status,
  ).toBe(403);
  expect((await call(path + "/avisos", "POST", body, ator, ["visualizar"], "outro")).status).toBe(
    404,
  );
  expect((await call(path + "/avisos", "POST", { ...body, versao: "antiga" })).status).toBe(409);
  expect((await call(path + "/avisos", "POST", { ...body, regra: "vence_hoje" })).status).toBe(409);
});
