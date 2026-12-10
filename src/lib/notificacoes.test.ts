import { expect, it } from "vitest";
import { avisosViagem, versaoAvisos } from "./notificacoes";
import { emptyViagem, toRow, viagemSchema } from "./viagens";
import type { Viagem } from "./viagens-api";
const agora = new Date("2026-12-10T16:00:00Z");
const viagem: Viagem = {
  ...toRow(viagemSchema.parse({ ...emptyViagem(), mc: "123", via_uf: "AM" })),
  id: "1",
  created_at: "2026-12-01",
  updated_at: "2026-12-01T16:00:00Z",
  status_viagem: "Em viagem",
};
it("reúne alertas ativos e renova marcas após alteração ou virada do dia no fuso da viagem", () => {
  const v = {
    ...viagem,
    avisos_tratados: [
      {
        regra: "ciot" as const,
        versao: versaoAvisos(viagem, agora),
        tratado_em: agora.toISOString(),
      },
    ],
  };
  expect(avisosViagem(v, agora).find((a) => a.regra === "ciot")?.tratado).toBe(true);
  expect(
    avisosViagem(v, new Date("2026-12-11T03:59:00Z")).find((a) => a.regra === "ciot")?.tratado,
  ).toBe(true);
  expect(
    avisosViagem(v, new Date("2026-12-11T04:00:00Z")).find((a) => a.regra === "ciot")?.tratado,
  ).toBe(false);
  expect(
    avisosViagem({ ...v, updated_at: "2026-12-10T17:00:00Z" }, agora).find(
      (a) => a.regra === "ciot",
    )?.tratado,
  ).toBe(false);
});
it("retira avisos resolvidos e mantém ocorrências abertas de viagens concluídas", () => {
  expect(avisosViagem({ ...viagem, status_viagem: "Finalizado" }, agora)).toEqual([]);
  const v = {
    ...viagem,
    status_viagem: "Finalizado" as const,
    ocorrencias_abertas: 2,
    prazo_ocorrencia: "2026-12-09",
  };
  expect(avisosViagem(v, agora)).toMatchObject([{ regra: "ocorrencias", prioridade: 3 }]);
  expect(
    avisosViagem({ ...viagem, status_ciot: "Emitido", mdf: "456", prazo_dias: 3 }, agora).some(
      (a) => ["ciot", "mdf", "sem_prazo"].includes(a.regra),
    ),
  ).toBe(false);
});
