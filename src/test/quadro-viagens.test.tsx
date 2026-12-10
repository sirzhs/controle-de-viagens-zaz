import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ComponentType, ReactNode } from "react";
import { AcessoContext } from "@/lib/acesso-client";
import { emptyViagem, STATUS_VIAGEM, toRow, viagemSchema } from "@/lib/viagens";
import { listViagens, type Viagem } from "@/lib/viagens-api";
import { Route } from "@/routes/_authenticated/viagens.index";

vi.mock("@/lib/viagens-api", async (original) => ({
  ...await original<typeof import("@/lib/viagens-api")>(),
  listViagens: vi.fn(),
}));
vi.mock("@tanstack/react-router", async (original) => ({
  ...await original<typeof import("@tanstack/react-router")>(),
  Link: ({ children }: { children: ReactNode }) => <a href="/viagens/teste">{children}</a>,
}));

afterEach(cleanup);

it("organiza as viagens nos cinco status e permite filtrar e limpar o quadro", async () => {
  const viagens: Viagem[] = STATUS_VIAGEM.map((status, index) => ({
    ...toRow(viagemSchema.parse({ ...emptyViagem(), mc: String(10000 + index), via_uf: "AM", status_viagem: status })),
    id: crypto.randomUUID(), created_at: "2026-11-10", updated_at: "2026-11-10",
  }));
  vi.mocked(listViagens).mockResolvedValue(viagens);
  const Lista = Route.options.component as ComponentType;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>
    <AcessoContext.Provider value={{ papel: "admin", permissoes: [] }}><Lista /></AcessoContext.Provider>
  </QueryClientProvider>);
  await screen.findByRole("link", { name: /MC 10000/ });
  for (const [index, status] of STATUS_VIAGEM.entries()) {
    const coluna = screen.getByRole("region", { name: status });
    expect(within(coluna).getByRole("link", { name: new RegExp("MC " + (10000 + index)) })).toBeVisible();
  }
  fireEvent.change(screen.getByRole("combobox", { name: "Status da viagem" }), { target: { value: "Finalizado" } });
  await waitFor(() => expect(screen.queryByRole("region", { name: "Em viagem" })).toBeNull());
  expect(screen.getByRole("region", { name: "Finalizado" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
  expect(screen.getByRole("region", { name: "Em viagem" })).toBeVisible();
  fireEvent.change(screen.getByRole("textbox", { name: "Buscar" }), { target: { value: "10000" } });
  expect(screen.queryByRole("link", { name: /MC 10001/ })).toBeNull();
  client.clear();
});
