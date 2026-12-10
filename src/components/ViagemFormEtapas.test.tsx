import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AcessoContext } from "@/lib/acesso-client";
import { ViagemFormView } from "./ViagemFormView";
import { emptyViagem } from "@/lib/viagens";
import { guardarParticipantes, listarCadastrosBase } from "@/lib/cadastros-base-client";
vi.mock("@/lib/cadastros-base-client", () => ({
  listarCadastrosBase: vi.fn(),
  consultarCadastroBase: vi.fn(),
  guardarParticipantes: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("segue motorista, identificação, documentação e rota, preservando os dados entre etapas", async () => {
  vi.mocked(listarCadastrosBase).mockResolvedValue([]);
  vi.mocked(guardarParticipantes).mockResolvedValue({
    motorista_cadastro_id: crypto.randomUUID(),
    veiculo_cadastro_id: crypto.randomUUID(),
  });
  const qc = new QueryClient();
  const salvar = vi.fn().mockResolvedValue(undefined);
  render(
    <QueryClientProvider client={qc}>
      <AcessoContext.Provider value={{ papel: "admin", permissoes: [] }}>
        <ViagemFormView
          initial={{ ...emptyViagem(), via_uf: "AM" }}
          submitLabel="Salvar viagem"
          onSubmit={salvar}
          onCancel={() => {}}
        />
      </AcessoContext.Provider>
    </QueryClientProvider>,
  );
  expect(screen.getByLabelText("Nome do motorista")).toBeVisible();
  expect(screen.getByLabelText(/^MC/)).not.toBeVisible();
  fireEvent.change(screen.getByLabelText("Nome do motorista"), { target: { value: "Pessoa" } });
  fireEvent.change(screen.getByLabelText("CPF do motorista"), { target: { value: "52998224725" } });
  fireEvent.change(screen.getByLabelText("Placa do cavalo"), { target: { value: "ABC1234" } });
  fireEvent.click(screen.getByRole("button", { name: "Próxima etapa" }));
  await waitFor(() => expect(screen.getByLabelText(/^MC/)).toBeVisible());
  expect(guardarParticipantes).toHaveBeenCalled();
  expect(salvar).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText(/^MC/), { target: { value: "12345" } });
  fireEvent.click(screen.getByRole("button", { name: "Próxima etapa" }));
  await waitFor(() => expect(screen.getByLabelText("MDF")).toBeVisible());
  expect(screen.getByLabelText(/^MC/)).not.toBeVisible();
  fireEvent.change(screen.getByLabelText("MDF"), { target: { value: "54321" } });
  fireEvent.click(screen.getByRole("button", { name: "Próxima etapa" }));
  await waitFor(() => expect(screen.getByText("Modal principal")).toBeVisible());
  fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
  expect(screen.getByLabelText("MDF")).toHaveValue("54321");
  fireEvent.click(screen.getByRole("button", { name: "Próxima etapa" }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar viagem" }));
  await waitFor(() =>
    expect(salvar).toHaveBeenCalledWith(
      expect.objectContaining({
        mc: "12345",
        mdf: "54321",
        motorista_nome: "Pessoa",
        placa_cavalo: "ABC1234",
      }),
    ),
  );
  qc.clear();
});
