import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ComponentType, ReactNode } from "react";
import { AcessoContext } from "@/lib/acesso-client";
import { emptyViagem, STATUS_VIAGEM, toRow, viagemSchema } from "@/lib/viagens";
import { getViagem, listViagens, type Viagem } from "@/lib/viagens-api";
import { Route } from "@/routes/_authenticated/viagens.index";

vi.mock("@/lib/viagens-api", async (original) => ({
  ...await original<typeof import("@/lib/viagens-api")>(),
  listViagens: vi.fn(),
  getViagem: vi.fn(),
}));
vi.mock("@tanstack/react-router", async (original) => ({
  ...await original<typeof import("@tanstack/react-router")>(),
  Link: ({ children }: { children: ReactNode }) => <a href="/viagens/teste">{children}</a>,
}));

afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); });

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
  await screen.findByRole("button", { name: /^MC 10000$/ });
  fireEvent.click(screen.getByRole("button", { name: "Quadro" }));
  for (const [index, status] of STATUS_VIAGEM.entries()) {
    const coluna = screen.getByRole("region", { name: status });
    expect(within(coluna).getByRole("button", { name: new RegExp("MC " + (10000 + index)) })).toBeVisible();
  }
  fireEvent.click(screen.getByRole("button", { name: "Filtros avançados" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Status da viagem" }), { target: { value: "Finalizado" } });
  await waitFor(() => expect(screen.queryByRole("region", { name: "Em viagem" })).toBeNull());
  expect(screen.getByRole("region", { name: "Finalizado" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
  expect(screen.getByRole("region", { name: "Em viagem" })).toBeVisible();
  fireEvent.change(screen.getByRole("textbox", { name: "Buscar" }), { target: { value: "10000" } });
  expect(screen.queryByRole("button", { name: /MC 10001/ })).toBeNull();
  client.clear();
});

function criarViagem(mc: string): Viagem {
  return {
    ...toRow(viagemSchema.parse({ ...emptyViagem(), mc, via_uf: "AM", base: "ZAZ LOGÍSTICA E - MANAUS" })),
    id: crypto.randomUUID(), created_at: "2026-11-10", updated_at: "2026-11-10",
  };
}

function abrirLista(viagens: Viagem[], admin = true) {
  vi.mocked(listViagens).mockResolvedValue(viagens);
  const Lista = Route.options.component as ComponentType;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>
    <AcessoContext.Provider value={{ papel: admin ? "admin" : "equipe", permissoes: admin ? [] : ["visualizar"] }}><Lista /></AcessoContext.Provider>
  </QueryClientProvider>);
  return client;
}

it("ordena a lista numericamente, configura colunas e abre detalhes sem sair da operação", async () => {
  const viagens = [criarViagem("20"), criarViagem("3")];
  vi.mocked(getViagem).mockResolvedValue(viagens[0]!);
  const client = abrirLista(viagens, false);
  await screen.findByRole("button", { name: "MC 20" });
  expect(screen.queryByRole("button", { name: "Excel" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Ordenar por MC" }));
  const linhas = within(screen.getByRole("table")).getAllByRole("row").slice(1);
  expect(within(linhas[0]!).getByRole("button", { name: "MC 3" })).toBeVisible();
  fireEvent.click(screen.getByText("Colunas", { exact: true }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Base" }));
  expect(screen.getByRole("columnheader", { name: "Base" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "MC 20" }));
  const painel = await screen.findByRole("dialog", { name: "MC 20" });
  expect(within(painel).getByRole("heading", { name: "Etapas do transporte" })).toBeVisible();
  expect(within(painel).queryByRole("button", { name: "Concluir viagem" })).toBeNull();
  expect(getViagem).toHaveBeenCalledWith(viagens[0]!.id);
  client.clear();
});

it("salva e reaplica filtros de base sem persistir a busca livre", async () => {
  const client = abrirLista([criarViagem("20")]);
  await screen.findByRole("button", { name: "MC 20" });
  fireEvent.change(screen.getByRole("combobox", { name: "Base" }), { target: { value: "ZAZ LOGÍSTICA E - MANAUS" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Buscar" }), { target: { value: "20" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar filtros" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Nome da visão" }), { target: { value: "Manaus" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar visão" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const salvas = JSON.parse(localStorage.getItem("zaz-visoes-viagens-v1")!);
  expect(salvas[0].filtros).toMatchObject({ base: "ZAZ LOGÍSTICA E - MANAUS", q: "" });
  fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Visões salvas" }), { target: { value: "Manaus" } });
  expect(screen.getByRole("combobox", { name: "Base" })).toHaveValue("ZAZ LOGÍSTICA E - MANAUS");
  expect(screen.getByRole("textbox", { name: "Buscar" })).toHaveValue("");
  client.clear();
});


it("filtra pendências e seleciona uma base pela torre de controle", async () => {
  const a = criarViagem("501");
  const b = { ...criarViagem("502"), base: "ZAZ TRANSPORTES E - BELEM", mdf: "900", status_ciot: "Emitido" as Viagem["status_ciot"] };
  const client = abrirLista([a,b]);
  fireEvent.click(screen.getByRole("button", { name: "Torre de controle" }));
  const torre = await screen.findByRole("region", {name:"Torre de controle"});
  expect(within(torre).getByRole("region", {name:"Central de pendências"})).toBeVisible();
  fireEvent.change(within(torre).getByRole("combobox", {name:"Tipo de pendência"}), {target:{value:"MDF não informado"}});
  expect(within(torre).queryByRole("button", {name:/MC 502/})).toBeNull();
  fireEvent.click(within(torre).getByRole("button", {name:/BELEM/}));
  expect(screen.getByRole("combobox", {name:"Base"})).toHaveValue(b.base);
  client.clear();
});

it("oferece documentos e relatórios filtrados sem liberar importação para a equipe",async()=>{
 const client=abrirLista([criarViagem("600")],false);
 await screen.findByRole("button",{name:"MC 600"});
 expect(screen.queryByRole("button",{name:"Importar planilha"})).toBeNull();
 fireEvent.click(screen.getByRole("button",{name:"Documentos"}));
 expect(screen.getByRole("region",{name:"Central de documentos"})).toBeVisible();
 fireEvent.click(screen.getByRole("button",{name:"Relatórios"}));
 expect(screen.getByRole("region",{name:"Relatórios operacionais"})).toBeVisible();
 expect(screen.queryByRole("button",{name:"Exportar relatório CSV"})).toBeNull();
 client.clear();
});

it("separa cargas por modal principal sem misturar fluvial, aéreo e rodoviário",async()=>{
 const rodoviaria={...criarViagem("801"),modal:"Rodoviário" as const};
 const fluvial={...criarViagem("802"),modal:"Aquaviário" as const};
 const aerea={...criarViagem("803"),modal:"Aéreo" as const};
 const client=abrirLista([rodoviaria,fluvial,aerea]);
 await screen.findByRole("button",{name:"MC 801"});
 fireEvent.click(screen.getByRole("button",{name:"Cargas: Fluvial"}));
 expect(screen.getByRole("combobox",{name:"Modal"})).toHaveValue("Aquaviário");
 expect(screen.getByRole("button",{name:"MC 802"})).toBeVisible();
 expect(screen.queryByRole("button",{name:"MC 801"})).toBeNull();
 expect(screen.queryByRole("button",{name:"MC 803"})).toBeNull();
 fireEvent.click(screen.getByRole("button",{name:"Cargas: Aéreo"}));
 expect(screen.getByRole("button",{name:"MC 803"})).toBeVisible();
 fireEvent.click(screen.getByRole("button",{name:"Cargas: Todos os transportes"}));
 expect(screen.getByRole("button",{name:"MC 801"})).toBeVisible();client.clear();
});
