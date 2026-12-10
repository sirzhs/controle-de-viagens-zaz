// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import { viagensApi, type ViagensDb } from "./viagens-store";
import { emptyViagem } from "./viagens";
const bancos: DatabaseSync[] = [];
afterEach(() => bancos.splice(0).forEach((d) => d.close()));
function setup() {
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
  const call = (
    path: string,
    method = "GET",
    body?: unknown,
    admin = true,
    owner = "zaz",
    permissoes: ("visualizar" | "cadastrar" | "editar_rota")[] = [
      "visualizar",
      "cadastrar",
      "editar_rota",
    ],
    origin = "https://test.invalid",
  ) =>
    viagensApi(
      new Request("https://test.invalid/api" + path, {
        method,
        headers: { "Content-Type": "application/json", Origin: origin },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
      db,
      owner,
      admin,
      permissoes,
    );
  return { sql, db, call };
}
const motorista = {
  tipo: "motorista",
  nome: "Pessoa de teste",
  cpf: "52998224725",
  vinculo: "Da casa",
};
it("persiste cadastro independente, evita duplicados e protege escopo e CPF", async () => {
  const { call, sql } = setup();
  const created = await call("/cadastros-base", "POST", motorista);
  expect(created.status).toBe(201);
  const { id } = await created.json();
  expect((await (await call("/cadastros-base", "POST", motorista)).json()).id).toBe(id);
  const lista = await (await call("/cadastros-base")).json();
  expect(lista).toHaveLength(1);
  expect(lista[0].dados.cpf).toContain("*");
  expect(
    (await (await call("/cadastros-base/" + id, "GET", undefined, false)).json()).dados.cpf,
  ).toContain("*");
  expect((await (await call("/cadastros-base/" + id)).json()).dados.cpf).toBe(motorista.cpf);
  expect(await (await call("/cadastros-base", "GET", undefined, true, "outro")).json()).toEqual([]);
  expect(
    (await call("/cadastros-base", "POST", motorista, true, "zaz", [], "https://evil.invalid"))
      .status,
  ).toBe(403);
  expect(
    (await call("/cadastros-base", "GET", undefined, false, "zaz", ["cadastrar"])).status,
  ).toBe(403);
  expect(
    (await call("/cadastros-base", "POST", { ...motorista, nome: "Outro nome" }, false)).status,
  ).toBe(409);
  expect(sql.prepare("SELECT count(*) AS n FROM viagens").get()?.["n"]).toBe(0);
});
it("seleciona dados no servidor sem copiar identificação/documentos e mantém snapshots antigos", async () => {
  const { call } = setup();
  const { id } = await (await call("/cadastros-base", "POST", motorista)).json();
  const veiculo = await (
    await call("/cadastros-base", "POST", {
      tipo: "veiculo",
      cavalo: "ABC-1234",
      carreta: "DEF1G23",
    })
  ).json();
  const form = {
    ...emptyViagem(),
    mc: "123",
    via_uf: "AM",
    motorista_cadastro_id: id,
    veiculo_cadastro_id: veiculo.id,
  };
  const created = await call("/viagens", "POST", form, false);
  expect(created.status).toBe(201);
  const tripid = (await created.json()).id;
  const trip = await (await call("/viagens/" + tripid)).json();
  expect(trip.motorista_nome).toBe(motorista.nome);
  expect(trip.motorista_cpf).toBe(motorista.cpf);
  expect(trip.placa_cavalo).toBe("ABC1234");
  expect(trip.mdf).toBeNull();
  expect(trip.ciot).toBeNull();
  await call("/cadastros-base", "POST", { ...motorista, nome: "Nome atualizado" });
  expect((await (await call("/viagens/" + tripid)).json()).motorista_nome).toBe(motorista.nome);
  expect((await call("/viagens", "POST", { ...form, mc: "456" }, false)).status).toBe(201);
  const all = await (await call("/viagens")).json();
  expect(all.find((v: { mc: string }) => v.mc === "456").motorista_nome).toBe("Nome atualizado");
  expect((await call("/viagens", "POST", { ...form, mc: "789" }, true, "outro")).status).toBe(400);
});
