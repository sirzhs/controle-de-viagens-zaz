import { createContext, useContext } from "react";
import type { Papel } from "./acesso";

export const AcessoContext = createContext<Papel | null>(null);
export const usePapel = () => useContext(AcessoContext);

export async function acesso(method = "GET", input?: { cpf: string; senha: string; papel: Papel } | { admin: string; consulta: string }, configurar = false) {
  const response = await fetch(configurar ? "/api/acesso/configurar" : "/api/acesso", {
    method,
    cache: "no-store",
    ...(input ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) } : {}),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.erro ?? "Não foi possível verificar o acesso.");
  return result as { papel: Papel | null; podeConfigurar?: boolean; senhaConsulta?: boolean; configurado?: boolean };
}
