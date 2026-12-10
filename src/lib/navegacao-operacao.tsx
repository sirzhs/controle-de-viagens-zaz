import { createContext, useContext, useState, type ReactNode } from "react";
export type ModuloOperacao = "viagens" | "torre" | "documentos" | "relatorios" | "ferramentas";
const Contexto = createContext<{ modulo: ModuloOperacao; selecionar: (modulo: ModuloOperacao) => void } | null>(null);
export function NavegacaoOperacaoProvider({ children }: { children: ReactNode }) {
  const [modulo, selecionar] = useState<ModuloOperacao>("viagens");
  return <Contexto.Provider value={{ modulo, selecionar }}>{children}</Contexto.Provider>;
}
export const useNavegacaoOperacao = () => useContext(Contexto);
