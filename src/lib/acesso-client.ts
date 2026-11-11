import { createContext, useContext } from "react";
import type { Papel, Sessao } from "./acesso";

export const AcessoContext = createContext<Sessao | null>(null);
export const usePapel = () => useContext(AcessoContext)?.papel;
export function usePermissao(permissao: Sessao["permissoes"][number]) {
  const session = useContext(AcessoContext);
  return session?.papel === "admin" || !!session?.permissoes.includes(permissao);
}

export async function acesso(method = "GET", input?: { documento: string; senha: string } | { admin: string }, configurar = false) {
  const response = await fetch(configurar ? "/api/acesso/configurar" : "/api/acesso", {
    method,
    cache: "no-store",
    ...(input ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) } : {}),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.erro ?? "Não foi possível verificar o acesso.");
  return result as { papel: Papel | null; permissoes?: Sessao["permissoes"]; podeConfigurar?: boolean; configurado?: boolean };
}
