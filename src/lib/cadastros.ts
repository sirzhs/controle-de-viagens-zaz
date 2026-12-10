import { isValidCpf, maskCpfForList, normalizePlaca, type ViagemForm } from "./viagens.ts";
import type { Viagem } from "./viagens-api.ts";
export const TIPOS_CADASTRO = ["motoristas", "veiculos", "balsas", "portos"] as const;
export type TipoCadastro = (typeof TIPOS_CADASTRO)[number];
export type CadastroReutilizavel = {
  id: string;
  nome: string;
  origem_mc: string;
  base: string;
  atualizado_em: string;
  dados: Partial<ViagemForm>;
};
export type CadastrosReutilizaveis = Record<TipoCadastro, CadastroReutilizavel[]>;
const normalizar = (v: string) =>
  v
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .toUpperCase();
export type OrigemCadastro = Pick<
  Viagem,
  | "id"
  | "mc"
  | "base"
  | "updated_at"
  | "motorista_nome"
  | "motorista_cpf"
  | "motorista_tipo"
  | "placa_cavalo"
  | "placa_carreta"
  | "balsa_empurrador"
  | "capitao_nome"
  | "porto"
>;
export function montarCadastros(viagens: OrigemCadastro[]): CadastrosReutilizaveis {
  const maps = {
    motoristas: new Map<string, CadastroReutilizavel>(),
    veiculos: new Map<string, CadastroReutilizavel>(),
    balsas: new Map<string, CadastroReutilizavel>(),
    portos: new Map<string, CadastroReutilizavel>(),
  };
  const ordenadas = [...viagens].sort(
    (a, b) => b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id),
  );
  for (const v of ordenadas) {
    function guardar(tipo: TipoCadastro, key: string, nome: string, dados: Partial<ViagemForm>) {
      if (!maps[tipo].has(key) && maps[tipo].size < 500)
        maps[tipo].set(key, {
          id: v.id,
          nome,
          origem_mc: v.mc,
          base: v.base || "",
          atualizado_em: v.updated_at,
          dados,
        });
    }
    if (v.motorista_nome?.trim()) {
      const valido = !!v.motorista_cpf && isValidCpf(v.motorista_cpf);
      // CPF completo participa somente da chave interna. A resposta sempre o mascara.
      guardar(
        "motoristas",
        valido ? "cpf:" + v.motorista_cpf!.replace(/\D/g, "") : "sem-cpf:" + v.id,
        v.motorista_nome,
        {
          motorista_nome: v.motorista_nome,
          motorista_tipo: v.motorista_tipo ?? "",
          motorista_cpf: valido ? maskCpfForList(v.motorista_cpf) : "",
        },
      );
    }
    const cavalo = v.placa_cavalo ? normalizePlaca(v.placa_cavalo) : null,
      carreta = v.placa_carreta ? normalizePlaca(v.placa_carreta) : null;
    if (cavalo || carreta)
      guardar(
        "veiculos",
        `${cavalo || ""}/${carreta || ""}`,
        [cavalo, carreta].filter(Boolean).join(" / "),
        { placa_cavalo: cavalo || "", placa_carreta: carreta || "" },
      );
    if (v.balsa_empurrador?.trim())
      guardar(
        "balsas",
        normalizar(v.balsa_empurrador) + "|" + normalizar(v.capitao_nome || ""),
        v.balsa_empurrador,
        { balsa_empurrador: v.balsa_empurrador, capitao_nome: v.capitao_nome || "" },
      );
    if (v.porto?.trim()) guardar("portos", normalizar(v.porto), v.porto, { porto: v.porto });
  }
  return Object.fromEntries(
    TIPOS_CADASTRO.map((t) => [t, [...maps[t].values()]]),
  ) as CadastrosReutilizaveis;
}
export function dadosDoCadastro(
  tipo: TipoCadastro,
  item: CadastroReutilizavel,
  original?: Viagem | null,
): Partial<ViagemForm> {
  if (tipo === "motoristas") {
    if (original && (original.updated_at !== item.atualizado_em || original.id !== item.id))
      throw new Error("A viagem de origem mudou. Atualize as sugestões antes de aplicar.");
    return {
      motorista_nome: item.dados.motorista_nome || "",
      motorista_tipo: item.dados.motorista_tipo || "",
      motorista_cpf:
        original?.motorista_cpf && isValidCpf(original.motorista_cpf) ? original.motorista_cpf : "",
    };
  }
  if (tipo === "veiculos")
    return {
      placa_cavalo: item.dados.placa_cavalo || "",
      placa_carreta: item.dados.placa_carreta || "",
    };
  if (tipo === "balsas")
    return {
      balsa_empurrador: item.dados.balsa_empurrador || "",
      capitao_nome: item.dados.capitao_nome || "",
    };
  return { porto: item.dados.porto || "" };
}
