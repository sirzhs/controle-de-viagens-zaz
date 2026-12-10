import { expect, it } from "vitest";
import { etapaSchema, documentoSchema, comparativoViagem } from "./operacao";
import { relatorioBases } from "./relatorios";
import { emptyViagem, toRow, viagemSchema } from "./viagens";
import type { Viagem } from "./viagens-api";
it("recusa links inseguros e cronologia impossível nas etapas", () => {
  expect(
    documentoSchema.safeParse({ tipo: "MC", nome: "MC", url: "javascript:alert(1)" }).success,
  ).toBe(false);
  expect(
    documentoSchema.safeParse({ tipo: "MC", nome: "MC", url: "https://user:pass@example.com" })
      .success,
  ).toBe(false);
  expect(
    etapaSchema.safeParse({
      modal: "Rodoviário",
      origem: "AM",
      destino: "PA",
      responsavel: "",
      prevista_inicio: "2026-12-11",
      prevista_fim: "2026-12-10",
      inicio: "",
      fim: "",
    }).success,
  ).toBe(false);
});
it("compara previsões explícitas e separa conclusões sem dados no relatório", () => {
  const v: Viagem = {
    ...toRow(
      viagemSchema.parse({
        ...emptyViagem(),
        mc: "1",
        via_uf: "AM",
        status_viagem: "Finalizado",
        planejamento: { inicio: "2026-12-01", fim: "2026-12-05" },
      }),
    ),
    id: "1",
    created_at: "",
    updated_at: "",
    inicio_em: "2026-12-02",
    conclusao_em: "2026-12-06",
  };
  expect(comparativoViagem(v)).toMatchObject({ desvioInicio: 1, desvioFim: 1 });
  const r = relatorioBases([v, { ...v, id: "2", conclusao_em: null }], new Date("2026-12-10"));
  expect(r[0]).toMatchObject({ total: 2, concluidas: 2, avaliadas: 1, noPrazo: 0, atrasoDias: 1 });
});
