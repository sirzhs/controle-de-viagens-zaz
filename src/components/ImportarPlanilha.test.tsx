import { afterEach, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ImportarPlanilha } from "./ImportarPlanilha";
import { listViagens } from "@/lib/viagens-api";
vi.mock("@/lib/viagens-api", () => ({ listViagens: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
it("mostra a prévia antes de gravar e conserva apenas o lote restante após falha", async () => {
  vi.mocked(listViagens).mockResolvedValue([]);
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ importadas: 20 }) })
    .mockResolvedValueOnce({ ok: false, json: async () => ({ erro: "Concorrência" }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ importadas: 1 }) });
  vi.stubGlobal("fetch", fetchMock);
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <ImportarPlanilha />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Importar planilha" }));
  const file = new File([""], "viagens.csv", { type: "text/csv" });
  Object.defineProperty(file, "text", {
    value: async () =>
      "data;mc;via_uf\n" +
      Array.from({ length: 21 }, (_, i) => `2026-12-10;${i + 1};AM`).join("\n"),
  });
  fireEvent.change(screen.getByLabelText("Planilha CSV"), { target: { files: [file] } });
  const confirmar = await screen.findByRole("button", {
    name: "Confirmar importação de 21 viagens",
  });
  expect(fetchMock).not.toHaveBeenCalled();
  fireEvent.click(confirmar);
  await screen.findByRole("button", { name: "Confirmar importação de 1 viagens" });
  expect(fetchMock).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: "Confirmar importação de 1 viagens" }));
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("21 viagens importadas"),
  );
  expect(JSON.parse(fetchMock.mock.calls[2]![1].body).viagens).toHaveLength(1);
  client.clear();
});
