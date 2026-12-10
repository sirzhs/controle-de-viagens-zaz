import { z } from "zod";
import { dataValida } from "./acompanhamento.ts";
export const TIPOS_OCORRENCIA = [
  "Atraso",
  "Avaria",
  "Retenção",
  "Documentação",
  "Operacional",
  "Outro",
] as const;
export const ocorrenciaSchema = z.object({
  id: z.string().uuid(),
  tipo: z.enum(TIPOS_OCORRENCIA),
  descricao: z
    .string()
    .trim()
    .min(5, "Descreva a ocorrência com pelo menos 5 caracteres")
    .max(1000),
  responsavel: z.string().trim().min(2, "Informe o responsável").max(120),
  prazo: z.string().refine(dataValida, "Informe um prazo válido"),
  criada_em: z.string().datetime(),
  criada_por: z.string().max(120),
  resolucao: z.string().max(1000),
  resolvida_em: z.string().datetime().nullable(),
  resolvida_por: z.string().max(120),
});
export type Ocorrencia = z.infer<typeof ocorrenciaSchema>;
export const acaoOcorrenciaSchema = z.discriminatedUnion("acao", [
  z.object({
    acao: z.literal("criar"),
    operacao_id: z.string().uuid(),
    tipo: z.enum(TIPOS_OCORRENCIA),
    descricao: z.string().trim().min(5).max(1000),
    responsavel: z.string().trim().min(2).max(120),
    prazo: z.string().refine(dataValida),
  }),
  z.object({
    acao: z.literal("resolver"),
    operacao_id: z.string().uuid(),
    id: z.string().uuid(),
    resolucao: z
      .string()
      .trim()
      .min(5, "Descreva a resolução com pelo menos 5 caracteres")
      .max(1000),
  }),
  z.object({
    acao: z.literal("reabrir"),
    operacao_id: z.string().uuid(),
    id: z.string().uuid(),
    motivo: z.string().trim().min(5).max(1000),
  }),
]);
