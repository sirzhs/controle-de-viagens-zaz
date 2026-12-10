import { expect, it } from "vitest";
import { pendenciasViagem, resumoOperacao } from "./torre-controle";
import { emptyViagem, toRow, viagemSchema } from "./viagens";
import type { Viagem } from "./viagens-api";
const agora = new Date("2026-12-10T16:00:00Z");
const v: Viagem = { ...toRow(viagemSchema.parse({ ...emptyViagem(), mc:"123/456", mdf:"789", via_uf:"AM", trecho:["PA"], prazo_dias:2 })), id:"1", created_at:"2026-12-01", updated_at:"2026-12-10T15:00:00Z", inicio_em:"2026-12-01", status_viagem:"Em viagem" };
it("prioriza atrasos e identifica divergência de documentos sem gerar pendências nas concluídas",()=>{
 expect(pendenciasViagem(v,agora).map(p=>p.motivo)).toContain("Conferir quantidade de MC/MDF");
 expect(pendenciasViagem({...v,status_viagem:"Finalizado"},agora)).toEqual([]);
 const resultado=resumoOperacao([{...v,id:"2",inicio_em:"2026-12-10"},v],agora);
 expect(resultado.pendencias[0]?.viagem.id).toBe("1");
 expect(resultado.bases[0]?.ativas).toBe(2);
 expect(resultado.bases[0]?.atrasadas).toBe(1);
});
it("não infere pontualidade quando faltam datas e calcula prazo inclusivo",()=>{
 const concluida={...v,status_viagem:"Finalizado" as const};
 const resumo=resumoOperacao([concluida,{...concluida,id:"2",conclusao_em:"2026-12-02"},{...concluida,id:"3",conclusao_em:"2026-12-03"}],agora);
 expect(resumo.avaliadas).toBe(2);expect(resumo.noPrazo).toBe(1);expect(resumo.concluidas).toBe(3);
});

it("mantém ocorrências abertas de viagens concluídas na fila e prioriza prazo vencido",()=>{
 const concluida={...v,status_viagem:"Finalizado" as const,ocorrencias_abertas:1,prazo_ocorrencia:"2026-12-09"};
 const resumo=resumoOperacao([concluida],agora);
 expect(resumo.pendencias).toHaveLength(1);
 expect(resumo.pendencias[0]?.itens).toContainEqual({motivo:"1 ocorrência(s) aberta(s)",prioridade:3});
});
