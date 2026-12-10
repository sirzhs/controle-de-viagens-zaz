// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { viagensApi, type ViagensDb } from "./viagens-store";
import { emptyViagem } from "./viagens";
it("importa lotes atomicamente e protege acesso, origem, duplicados e escopo", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("../../drizzle/0000_viagens.sql", import.meta.url), "utf8"));
  const db: ViagensDb = {
    async all<T>(s: string, ...v: string[]) {
      return sqlite.prepare(s).all(...v) as T[];
    },
    async run(s, ...v) {
      return Number(sqlite.prepare(s).run(...v).changes);
    },
  };
  const call = (viagens: unknown[], admin = true, origin = "https://test.invalid", owner = "zaz") =>
    viagensApi(
      new Request("https://test.invalid/api/viagens/importacao", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify({ viagens }),
      }),
      db,
      owner,
      admin,
      ["visualizar", "cadastrar"],
    );
  const v = { ...emptyViagem(), data: "2026-12-10", mc: "10", via_uf: "AM" };
  expect((await call([v], false)).status).toBe(403);
  expect((await call([v], true, "https://evil.invalid")).status).toBe(403);
  expect((await call([v])).status).toBe(201);
  expect((await call([v, { ...v, mc: "20" }])).status).toBe(409);
  expect(sqlite.prepare("SELECT count(*) AS n FROM viagens").get()?.["n"]).toBe(1);
  expect((await call([v], true, "https://test.invalid", "outra-base")).status).toBe(201);
  expect((await call([{ ...v, mc: "30", status_viagem: "Finalizado" }])).status).toBe(400);
  expect((await call([{ ...v, mc: "40", data: "2026-02-30" }])).status).toBe(400);
  expect(
    (await call(Array.from({ length: 20 }, (_, i) => ({ ...v, mc: String(100 + i) })))).status,
  ).toBe(201);
  sqlite.close();
});
it("novos campos persistem e somente administradores podem alterá-los", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("../../drizzle/0000_viagens.sql", import.meta.url), "utf8"));
  const db: ViagensDb = {
    async all<T>(s: string, ...v: string[]) {
      return sqlite.prepare(s).all(...v) as T[];
    },
    async run(s, ...v) {
      return Number(sqlite.prepare(s).run(...v).changes);
    },
  };
  const v = {
    ...emptyViagem(),
    mc: "1",
    via_uf: "AM",
    planejamento: { inicio: "2026-12-10", fim: "2026-12-12" },
    etapas: [
      {
        modal: "Aéreo",
        origem: "Manaus",
        destino: "Belém",
        responsavel: "Operação",
        prevista_inicio: "2026-12-10",
        prevista_fim: "2026-12-11",
        inicio: "",
        fim: "",
      },
    ],
    documentos: [{ tipo: "Comprovante", nome: "Entrega", url: "https://example.com/arquivo.pdf" }],
  };
  const call = (path: string, method: string, body?: unknown, admin = true) =>
    viagensApi(
      new Request("https://test.invalid/api/viagens" + path, {
        method,
        ...(body
          ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
          : {}),
      }),
      db,
      "zaz",
      admin,
      ["visualizar", "cadastrar", "editar_rota"],
    );
  expect((await call("", "POST", v, false)).status).toBe(403);
  const created = await call("", "POST", v);
  expect(created.status).toBe(201);
  const { id } = (await created.json()) as { id: string };
  const trip = await (await call("/" + id, "GET")).json();
  expect(trip.planejamento).toEqual(v.planejamento);
  expect(trip.etapas).toHaveLength(1);
  expect(
    (
      await call(
        "/" + id,
        "PUT",
        { ...v, planejamento: { inicio: "", fim: "" }, versao: trip.updated_at },
        false,
      )
    ).status,
  ).toBe(403);
  sqlite.close();
});
