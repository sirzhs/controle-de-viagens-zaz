import { afterEach, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AcessoContext } from "@/lib/acesso-client";
import { OcorrenciasViagem } from "./OcorrenciasViagem";
import { HistoricoAlteracoes } from "./HistoricoAlteracoes";
import { emptyViagem, toRow, viagemSchema } from "@/lib/viagens";
import type { Viagem } from "@/lib/viagens-api";
const viagem: Viagem = {
  ...toRow(viagemSchema.parse({ ...emptyViagem(), mc: "123", via_uf: "AM" })),
  id: crypto.randomUUID(),
  created_at: "2026-12-10",
  updated_at: "2026-12-10",
};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("envia ocorrência com responsável e prazo sem permitir autoria pelo navegador", async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: viagem.id }) });
  vi.stubGlobal("fetch", fetchMock);
  const qc = new QueryClient();
  render(
    <QueryClientProvider client={qc}>
      <AcessoContext.Provider
        value={{ papel: "equipe", permissoes: ["visualizar", "atualizar_status"] }}
      >
        <OcorrenciasViagem viagem={viagem} />
      </AcessoContext.Provider>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Registrar ocorrência" }));
  fireEvent.change(screen.getByLabelText("Descrição"), {
    target: { value: "Retenção da carga no porto" },
  });
  fireEvent.change(screen.getByLabelText("Responsável"), { target: { value: "Base Manaus" } });
  fireEvent.change(screen.getByLabelText("Prazo de tratamento"), {
    target: { value: "2026-12-12" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Salvar ocorrência" }));
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Salvar ocorrência" })).toBeNull(),
  );
  const payload = JSON.parse(fetchMock.mock.calls[0]![1].body);
  expect(payload).toMatchObject({ acao: "criar", responsavel: "Base Manaus", prazo: "2026-12-12" });
  expect(payload.ator).toBeUndefined();
  expect(payload.operacao_id).toBeTruthy();
  qc.clear();
});
it("mantém leitura da ocorrência para a equipe sem liberar histórico administrativo", () => {
  const qc = new QueryClient();
  render(
    <QueryClientProvider client={qc}>
      <AcessoContext.Provider value={{ papel: "equipe", permissoes: ["visualizar"] }}>
        <OcorrenciasViagem viagem={viagem} />
        <HistoricoAlteracoes viagem={viagem} />
      </AcessoContext.Provider>
    </QueryClientProvider>,
  );
  expect(screen.getByRole("region", { name: "Ocorrências da viagem" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Registrar ocorrência" })).toBeNull();
  expect(screen.queryByRole("region", { name: "Histórico de alterações" })).toBeNull();
  qc.clear();
});
it("exibe autoria e valores anteriores e posteriores para administradores", () => {
  render(
    <AcessoContext.Provider value={{ papel: "admin", permissoes: [] }}>
      <HistoricoAlteracoes
        viagem={{
          ...viagem,
          auditoria: [
            {
              id: crypto.randomUUID(),
              em: "2026-12-10T16:00:00Z",
              ator: { id: "1", nome: "Operadora", papel: "equipe" },
              acao: "Edição da viagem",
              alteracoes: [{ campo: "base", antes: "Manaus", depois: "Belém" }],
            },
          ],
        }}
      />
    </AcessoContext.Provider>,
  );
  fireEvent.click(screen.getByText("Operadora"));
  expect(screen.getByText("Manaus")).toBeVisible();
  expect(screen.getByText("Belém")).toBeVisible();
});

it("mostra a abertura no fuso da viagem e mantém o prazo como data civil",()=>{
 const qc=new QueryClient();render(<QueryClientProvider client={qc}><AcessoContext.Provider value={{papel:"equipe",permissoes:["visualizar"]}}><OcorrenciasViagem viagem={{...viagem,ocorrencias:[{id:crypto.randomUUID(),tipo:"Operacional",descricao:"Teste de data local",responsavel:"Equipe",prazo:"2026-12-12",criada_em:"2026-12-11T02:00:00Z",criada_por:"Operadora",resolucao:"",resolvida_em:null,resolvida_por:""}]}}/></AcessoContext.Provider></QueryClientProvider>);
 expect(screen.getByText(/Aberta por Operadora/)).toHaveTextContent("10/12/2026");
 expect(screen.getByText(/Responsável: Equipe/)).toHaveTextContent("12/12/2026");qc.clear();
});
