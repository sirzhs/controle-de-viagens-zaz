import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AcessoContext } from "@/lib/acesso-client";
import { ReutilizarCadastros } from "./ReutilizarCadastros";
import { getCadastros, getViagem } from "@/lib/viagens-api";
import { montarCadastros } from "@/lib/cadastros";
import { emptyViagem, toRow, viagemSchema } from "@/lib/viagens";
import type { Viagem } from "@/lib/viagens-api";
vi.mock("@/lib/viagens-api", () => ({ getCadastros: vi.fn(), getViagem: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const v: Viagem = {
  ...toRow(
    viagemSchema.parse({
      ...emptyViagem(),
      mc: "123",
      via_uf: "AM",
      motorista_nome: "Pessoa",
      motorista_cpf: "52998224725",
    }),
  ),
  id: crypto.randomUUID(),
  created_at: "2026-12-10",
  updated_at: "2026-12-10",
};
it("só aplica após escolha explícita e obtém CPF completo apenas na seleção administrativa", async () => {
  vi.mocked(getCadastros).mockResolvedValue(montarCadastros([v]));
  vi.mocked(getViagem).mockResolvedValue(v);
  const aplicar = vi.fn();
  const qc = new QueryClient();
  render(
    <QueryClientProvider client={qc}>
      <AcessoContext.Provider value={{ papel: "admin", permissoes: [] }}>
        <ReutilizarCadastros onApply={aplicar} />
      </AcessoContext.Provider>
    </QueryClientProvider>,
  );
  expect(getCadastros).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Buscar cadastro" }));
  await screen.findByRole("option", { name: /Pessoa/ });
  fireEvent.change(screen.getByLabelText("Cadastro encontrado"), { target: { value: v.id } });
  expect(aplicar).not.toHaveBeenCalled();
  expect(getViagem).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Aplicar dados ao formulário" }));
  await waitFor(() =>
    expect(aplicar).toHaveBeenCalledWith({
      motorista_nome: "Pessoa",
      motorista_tipo: "",
      motorista_cpf: "52998224725",
    }),
  );
  qc.clear();
});
it("não consulta dados para acesso somente de cadastro e não reutiliza CPF mascarado da equipe", async () => {
  const qc = new QueryClient();
  const aplicar = vi.fn();
  const { rerender } = render(
    <QueryClientProvider client={qc}>
      <AcessoContext.Provider value={{ papel: "equipe", permissoes: ["cadastrar"] }}>
        <ReutilizarCadastros onApply={aplicar} />
      </AcessoContext.Provider>
    </QueryClientProvider>,
  );
  expect(screen.queryByRole("button", { name: "Buscar cadastro" })).toBeNull();
  expect(getCadastros).not.toHaveBeenCalled();
  vi.mocked(getCadastros).mockResolvedValue(montarCadastros([v]));
  rerender(
    <QueryClientProvider client={qc}>
      <AcessoContext.Provider value={{ papel: "equipe", permissoes: ["visualizar", "cadastrar"] }}>
        <ReutilizarCadastros onApply={aplicar} />
      </AcessoContext.Provider>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Buscar cadastro" }));
  await screen.findByRole("option", { name: /Pessoa/ });
  fireEvent.change(screen.getByLabelText("Cadastro encontrado"), { target: { value: v.id } });
  fireEvent.click(screen.getByRole("button", { name: "Aplicar dados ao formulário" }));
  await waitFor(() =>
    expect(aplicar).toHaveBeenCalledWith({
      motorista_nome: "Pessoa",
      motorista_tipo: "",
      motorista_cpf: "",
    }),
  );
  expect(getViagem).not.toHaveBeenCalled();
  qc.clear();
});
