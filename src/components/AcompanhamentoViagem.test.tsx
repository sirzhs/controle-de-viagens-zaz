import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AcompanhamentoViagem } from "./AcompanhamentoViagem";
import { AcessoContext } from "@/lib/acesso-client";
import { emptyViagem, toRow, viagemSchema } from "@/lib/viagens";

afterEach(() => { cleanup(); vi.useRealTimers(); });

it("mantém o contador e permite percorrer dias anteriores e previstos", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-02-05T15:00:00Z"));
  const viagem = {
    ...toRow(viagemSchema.parse({
      ...emptyViagem(), via_uf: "SP", mc: "TESTE", modal: "Aéreo",
      status_viagem: "Em viagem", prazo_dias: 70, fuso_horario: "America/Sao_Paulo",
    })),
    id: crypto.randomUUID(), created_at: "2026-01-01", updated_at: "2026-01-01", inicio_em: "2026-01-01",
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AcessoContext.Provider value={{ papel: "equipe", permissoes: ["visualizar"] }}>
        <AcompanhamentoViagem viagem={viagem} onSaved={async () => {}} />
      </AcessoContext.Provider>
    </QueryClientProvider>,
  );
  expect(screen.getByText("Dia 36 de 70")).toBeInTheDocument();
  expect(screen.getByText("Dia 29 · 29/01/2026")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Dias seguintes" }));
  expect(screen.getByText("Dia 43 · 12/02/2026")).toBeInTheDocument();
  expect(screen.getAllByText("Previsto")).toHaveLength(14);
  fireEvent.click(screen.getByRole("button", { name: "Dias anteriores" }));
  expect(screen.getByText("Dia 29 · 29/01/2026")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Concluir viagem" })).toBeNull();
});
