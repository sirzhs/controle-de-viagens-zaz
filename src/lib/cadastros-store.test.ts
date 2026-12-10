// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { viagensApi, type ViagensDb } from "./viagens-store";
import { emptyViagem, toRow, viagemSchema } from "./viagens";
it("restringe consulta por permissão e escopo, sempre oculta CPF e não grava viagens", async () => {
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync(new URL("../../drizzle/0000_viagens.sql", import.meta.url), "utf8"));
  const db: ViagensDb = {
    async all<T>(s: string, ...v: string[]) {
      return sql.prepare(s).all(...v) as T[];
    },
    async run(s, ...v) {
      return Number(sql.prepare(s).run(...v).changes);
    },
  };
  const r = toRow(
    viagemSchema.parse({
      ...emptyViagem(),
      mc: "1",
      via_uf: "AM",
      motorista_nome: "Pessoa",
      motorista_cpf: "52998224725",
    }),
  );
  sql
    .prepare("INSERT INTO viagens VALUES (?,?,?,?,?,?)")
    .run(crypto.randomUUID(), "zaz", r.data, JSON.stringify(r), "2026-12-10", "2026-12-10");
  const req = () => new Request("https://test.invalid/api/viagens/cadastros");
  expect((await viagensApi(req(), db, "zaz", false, ["cadastrar"])).status).toBe(403);
  const a = await viagensApi(req(), db, "zaz", true);
  const c = await a.json();
  expect(c.motoristas).toHaveLength(1);
  expect(c.motoristas[0].dados.motorista_cpf).toContain("*");
  expect(JSON.stringify(c)).not.toContain("52998224725");
  const b = await (await viagensApi(req(), db, "outro", true)).json();
  expect(b.motoristas).toEqual([]);
  expect((await viagensApi(new Request(req(), { method: "POST" }), db, "zaz", true)).status).toBe(
    405,
  );
  expect(sql.prepare("SELECT count(*) as n FROM viagens").get()?.["n"]).toBe(1);
  sql.close();
});
