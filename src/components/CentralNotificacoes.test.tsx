import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CentralNotificacoes } from "./CentralNotificacoes";
import { emptyViagem, toRow, viagemSchema } from "@/lib/viagens";
import type { Viagem } from "@/lib/viagens-api";
import { versaoAvisos } from "@/lib/notificacoes";
const agora = new Date("2026-12-10T16:00:00Z");
const v: Viagem = {
  ...toRow(
    viagemSchema.parse({ ...emptyViagem(), mc: "123", via_uf: "AM", mdf: "456", prazo_dias: 3 }),
  ),
  id: crypto.randomUUID(),
  created_at: "2026-12-10",
  updated_at: "2026-12-10T15:00:00Z",
};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("abre a viagem e trata o aviso sem enviar identidade pelo navegador", async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: v.id }) });
  vi.stubGlobal("fetch", fetchMock);
  const abrir = vi.fn();
  const qc = new QueryClient();
  render(
    <QueryClientProvider client={qc}>
      <CentralNotificacoes viagens={[v]} agora={agora} onOpen={abrir} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /Abrir viagem MC 123/ }));
  expect(abrir).toHaveBeenCalledWith(v.id);
  fireEvent.click(screen.getByRole("button", { name: /Marcar como tratado/ }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  const body = JSON.parse(fetchMock.mock.calls[0]![1].body);
  expect(body).toEqual({ regra: "ciot", versao: versaoAvisos(v, agora), tratado: true });
  qc.clear();
});
it("separa avisos tratados dos pendentes e permite desfazer a marcação", () => {
  const qc = new QueryClient();
  render(
    <QueryClientProvider client={qc}>
      <CentralNotificacoes
        viagens={[
          {
            ...v,
            avisos_tratados: [
              { regra: "ciot", versao: versaoAvisos(v, agora), tratado_em: agora.toISOString() },
            ],
          },
        ]}
        agora={agora}
        onOpen={() => {}}
      />
    </QueryClientProvider>,
  );
  expect(screen.getByText("Nenhum aviso neste filtro.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "tratados" }));
  expect(screen.getByRole("button", { name: /Marcar como pendente/ })).toBeVisible();
  qc.clear();
});
