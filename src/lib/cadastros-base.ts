import { z } from "zod";
import { isValidCpf, normalizePlaca, TIPOS_MOTORISTA, onlyDigits } from "./viagens.ts";
export const motoristaBaseSchema = z.object({
  tipo: z.literal("motorista"),
  nome: z.string().trim().min(2).max(150),
  cpf: z.string().transform(onlyDigits).refine(isValidCpf, "CPF inválido"),
  vinculo: z.enum(TIPOS_MOTORISTA).or(z.literal("")),
});
export const veiculoBaseSchema = z.object({
  tipo: z.literal("veiculo"),
  cavalo: z
    .string()
    .transform((v) => normalizePlaca(v) ?? v)
    .refine((v) => !!normalizePlaca(v), "Informe uma placa de cavalo válida"),
  carreta: z
    .string()
    .transform((v) => (v ? (normalizePlaca(v) ?? v) : ""))
    .refine((v) => !v || !!normalizePlaca(v), "Placa de carreta inválida"),
});
export const cadastroBaseSchema = z.union([motoristaBaseSchema, veiculoBaseSchema]);
export type DadosCadastroBase = z.infer<typeof cadastroBaseSchema>;
export type CadastroBase = {
  id: string;
  tipo: "motorista" | "veiculo";
  dados: DadosCadastroBase;
  created_at: string;
  updated_at: string;
};
export function chaveCadastro(d: DadosCadastroBase) {
  return d.tipo === "motorista" ? d.cpf : d.cavalo + "/" + d.carreta;
}
