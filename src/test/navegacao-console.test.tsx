import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ComponentType, ReactNode } from "react";
import { acesso } from "@/lib/acesso-client";
import { listViagens } from "@/lib/viagens-api";
import { Route } from "@/routes/_authenticated/route";
const navegar = vi.hoisted(() => vi.fn());
vi.mock("@/lib/acesso-client", async original => ({ ...await original<typeof import("@/lib/acesso-client")>(), acesso: vi.fn() }));
vi.mock("@/lib/viagens-api", async original => ({ ...await original<typeof import("@/lib/viagens-api")>(), listViagens: vi.fn() }));
vi.mock("@tanstack/react-router", async original => ({
  ...await original<typeof import("@tanstack/react-router")>(),
  Link: ({ children, to, onClick }: { children: ReactNode; to: string; onClick?: () => void }) => <a href={to} onClick={onClick}>{children}</a>,
  Outlet: () => <div>Conteúdo da página</div>,
  useNavigate: () => navegar,
  useRouterState: () => "/viagens",
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function abrir(papel: "admin" | "equipe", permissoes: ("visualizar")[] = []) {
  vi.mocked(acesso).mockResolvedValue({ papel, permissoes });
  vi.mocked(listViagens).mockResolvedValue([]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const Layout = Route.options.component as ComponentType;
  render(<QueryClientProvider client={client}><Layout /></QueryClientProvider>);
  return client;
}
it("mantém módulos na lateral e abre administração somente pela engrenagem", async () => {
  const client = abrir("admin");
  await screen.findByRole("navigation", { name: "Menu do sistema" });
  expect(screen.queryByRole("link", { name: "Usuários" })).toBeNull();
  expect(screen.queryByRole("button", { name: /^Notificações/ })).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Torre de controle" }));
  expect(navegar).toHaveBeenCalledWith({ to: "/viagens" });
  expect(screen.getByRole("button", { name: "Torre de controle" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "Abrir configurações" }));
  const config = await screen.findByRole("dialog", { name: "Configurações do sistema" });
  expect(within(config).getByRole("link", { name: "Usuários" })).toHaveAttribute("href", "/usuarios");
  expect(within(config).getByRole("link", { name: "Backup" })).toHaveAttribute("href", "/backup");
  expect(within(config).getByRole("button", { name: "Sair" })).toBeVisible();
  client.clear();
});
it("abre avisos pelo sino e mantém administração oculta para equipe", async () => {
  const client = abrir("equipe", ["visualizar"]);
  fireEvent.click(await screen.findByRole("button", { name: "Notificações: 0 pendentes" }));
  expect(await screen.findByRole("region", { name: "Central de notificações" })).toBeVisible();
  fireEvent.keyDown(screen.getByRole("dialog", { name: "Notificações da operação" }), { key: "Escape" });
  fireEvent.click(screen.getByRole("button", { name: "Abrir configurações" }));
  const config = await screen.findByRole("dialog", { name: "Configurações do sistema" });
  expect(within(config).queryByRole("link", { name: "Usuários" })).toBeNull();
  expect(within(config).queryByRole("link", { name: "Backup" })).toBeNull();
  client.clear();
});
it("não consulta viagens nem exibe o sino sem permissão de visualizar", async () => {
  const client = abrir("equipe");
  await screen.findByRole("button", { name: "Abrir configurações" });
  expect(listViagens).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: /^Notificações/ })).toBeNull();
  client.clear();
});
