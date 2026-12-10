import { afterEach, expect, it } from "vitest";
import { correspondeAlerta, filtrosIniciais, filtrarViagens, lerPreferenciasPainel, lerVisoesSalvas, salvarVisoesSalvas } from "./viagens-painel";
import { emptyViagem, toRow, viagemSchema } from "./viagens";
import type { Viagem } from "./viagens-api";

afterEach(() => localStorage.clear());
const agora = new Date("2026-12-10T04:30:00Z");
const viagem: Viagem = {
  ...toRow(viagemSchema.parse({ ...emptyViagem(), mc: "12345/54321", via_uf: "AM", trecho: ["PA"], motorista_nome: "José Silva", prazo_dias: 2, status_viagem: "Em viagem" })),
  id: crypto.randomUUID(), created_at: "2026-12-08", updated_at: "2026-12-08T04:00:00Z",
  inicio_em: "2026-12-09",
};

it("calcula vencimento no fuso da viagem e exclui viagens finalizadas dos alertas", () => {
  expect(correspondeAlerta(viagem, "vence_hoje", agora)).toBe(true);
  expect(correspondeAlerta(viagem, "atrasada", agora)).toBe(false);
  expect(correspondeAlerta(viagem, "sem_atualizacao", agora)).toBe(true);
  expect(correspondeAlerta({ ...viagem, prazo_dias: null }, "sem_prazo", agora)).toBe(true);
  const atrasada = { ...viagem, inicio_em: "2026-12-08" };
  expect(correspondeAlerta(atrasada, "vence_hoje", agora)).toBe(false);
  expect(correspondeAlerta(atrasada, "atrasada", agora)).toBe(true);
  for (const alerta of ["atrasada", "vence_hoje", "sem_prazo", "sem_atualizacao"]) {
    expect(correspondeAlerta({ ...atrasada, status_viagem: "Finalizado" }, alerta, agora)).toBe(false);
  }
});

it("combina base, busca sem acentos, etapa e alerta", () => {
  const filtros = { ...filtrosIniciais, q: "Jose", fase: "andamento", alerta: "vence_hoje" };
  expect(filtrarViagens([viagem], filtros, agora)).toHaveLength(1);
  expect(filtrarViagens([viagem], { ...filtros, base: "Outra base" }, agora)).toHaveLength(0);
  expect(filtrarViagens([viagem], { ...filtros, fase: "concluidas" }, agora)).toHaveLength(0);
});

it("recupera armazenamento inválido e omite buscas pessoais das visões salvas", () => {
  localStorage.setItem("zaz-painel-viagens-v1", '{"modo":"invalido","colunas":["senha"]}');
  expect(lerPreferenciasPainel().modo).toBe("lista");
  localStorage.setItem("zaz-visoes-viagens-v1", "invalido");
  expect(lerVisoesSalvas()).toEqual([]);
  expect(salvarVisoesSalvas([{ nome: "Manaus", filtros: { ...filtrosIniciais, q: "documento privado", base: "Manaus" } }])).toBe(true);
  expect(localStorage.getItem("zaz-visoes-viagens-v1")).not.toContain("documento privado");
  expect(lerVisoesSalvas()[0]?.filtros.base).toBe("Manaus");
});
