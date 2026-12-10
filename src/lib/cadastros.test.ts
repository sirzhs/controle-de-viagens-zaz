import { expect, it } from "vitest";
import { montarCadastros, dadosDoCadastro } from "./cadastros";
import { emptyViagem, toRow, viagemSchema } from "./viagens";
import type { Viagem } from "./viagens-api";
const v: Viagem = {
  ...toRow(
    viagemSchema.parse({
      ...emptyViagem(),
      mc: "123",
      via_uf: "AM",
      motorista_nome: "Pessoa",
      motorista_cpf: "52998224725",
      placa_cavalo: "ABC1234",
      placa_carreta: "DEF1G23",
      balsa_empurrador: "Balsa Amazonas",
      capitao_nome: "Capitão",
      porto: "Porto de Belém",
    }),
  ),
  id: "1",
  created_at: "2026-12-01",
  updated_at: "2026-12-01",
};
it("usa os dados mais recentes do CPF sem expô-lo no catálogo e mantém homônimos separados", () => {
  const c = montarCadastros([
    v,
    { ...v, id: "2", updated_at: "2026-12-02", motorista_nome: "Pessoa atualizada" },
    { ...v, id: "3", motorista_cpf: "11144477735" },
  ]);
  expect(c.motoristas).toHaveLength(2);
  expect(c.motoristas[0]?.nome).toBe("Pessoa atualizada");
  expect(JSON.stringify(c)).not.toContain("52998224725");
  expect(JSON.stringify(c)).not.toContain("11144477735");
  expect(
    montarCadastros([
      { ...v, motorista_cpf: null },
      { ...v, id: "2", motorista_cpf: null },
    ]).motoristas,
  ).toHaveLength(2);
  expect(c.veiculos).toHaveLength(1);
  expect(c.portos).toHaveLength(1);
});
it("aplica somente o grupo escolhido, limpa placas ausentes e rejeita origem alterada", () => {
  const c = montarCadastros([v]);
  const motorista = c.motoristas[0]!;
  expect(dadosDoCadastro("motoristas", motorista).motorista_cpf).toBe("");
  expect(dadosDoCadastro("motoristas", motorista, v).motorista_cpf).toBe(v.motorista_cpf);
  expect(() =>
    dadosDoCadastro("motoristas", motorista, { ...v, updated_at: "2026-12-03" }),
  ).toThrow(/origem mudou/);
  expect(dadosDoCadastro("portos", c.portos[0]!)).toEqual({ porto: "Porto de Belém" });
  expect(
    dadosDoCadastro("veiculos", { ...c.veiculos[0]!, dados: { placa_cavalo: "ABC1234" } }),
  ).toEqual({ placa_cavalo: "ABC1234", placa_carreta: "" });
  expect(dadosDoCadastro("balsas", c.balsas[0]!)).not.toHaveProperty("porto");
});
