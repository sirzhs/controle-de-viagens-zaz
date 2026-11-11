import { isValidCpf } from "./viagens.ts";

export const PERMISSOES = {
  visualizar: "Visualizar viagens",
  cadastrar: "Cadastrar viagens",
  atualizar_status: "Atualizar status das viagens",
  editar_rota: "Editar rota e dados da viagem",
} as const;

export type Permissao = keyof typeof PERMISSOES;
export type Usuario = {
  documento: string;
  nome: string;
  ativo: boolean;
  permissoes: Permissao[];
  temSenha: boolean;
};

export function normalizarDocumento(value: unknown) {
  if (typeof value !== "string" || !/^[a-z0-9./\s-]+$/i.test(value)) return "";
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function documentoValido(value: unknown): string | null {
  const digits = normalizarDocumento(value);
  if (digits.length === 11) return isValidCpf(digits) ? digits : null;
  if (!/^[A-Z0-9]{12}[0-9]{2}$/.test(digits) || /^(\d)\1+$/.test(digits)) return null;
  const dv = (len: number) => {
    const sum = [...digits.slice(0, len)].reduce(
      (total, digit, i) => total + (digit.charCodeAt(0) - 48) * (((len - i - 1) % 8) + 2),
      0,
    );
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return dv(12) === Number(digits[12]) && dv(13) === Number(digits[13]) ? digits : null;
}

export function permissoesValidas(value: unknown): value is Permissao[] {
  return (
    Array.isArray(value) &&
    value.length <= Object.keys(PERMISSOES).length &&
    value.every((entry) => typeof entry === "string" && Object.hasOwn(PERMISSOES, entry)) &&
    new Set(value).size === value.length &&
    (value.includes("visualizar") || (!value.includes("atualizar_status") && !value.includes("editar_rota")))
  );
}
