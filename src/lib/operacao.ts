import { z } from "zod";
import { dataValida, diferencaDias, andamento } from "./acompanhamento.ts";
import type { Viagem } from "./viagens-api.ts";
const dia = z.string().refine((v) => v === "" || dataValida(v), "Informe uma data válida");
export const etapaSchema = z
  .object({
    modal: z.enum(["Rodoviário", "Aquaviário", "Aéreo"]),
    origem: z.string().trim().min(1).max(100),
    destino: z.string().trim().min(1).max(100),
    responsavel: z.string().trim().max(100),
    prevista_inicio: dia,
    prevista_fim: dia,
    inicio: dia,
    fim: dia,
  })
  .superRefine((v, ctx) => {
    for (const [a, b] of [
      ["prevista_inicio", "prevista_fim"],
      ["inicio", "fim"],
    ] as const) {
      if (v[a] && v[b] && v[b] < v[a])
        ctx.addIssue({
          code: "custom",
          path: [b],
          message: "O término deve ser igual ou posterior ao início",
        });
    }
    if (v.fim && !v.inicio)
      ctx.addIssue({ code: "custom", path: ["inicio"], message: "Informe o início realizado" });
  });
export const documentoSchema = z.object({
  tipo: z.enum(["MC", "MDF", "CIOT", "Comprovante", "Outro"]),
  nome: z.string().trim().min(1).max(100),
  url: z
    .string()
    .trim()
    .max(1000)
    .url()
    .refine((v) => {
      try {
        const u = new URL(v);
        return u.protocol === "https:" && !u.username && !u.password;
      } catch {
        return false;
      }
    }, "Use um link HTTPS sem credenciais"),
});
export const planejamentoSchema = z.object({ inicio: dia, fim: dia }).superRefine((v, ctx) => {
  if (v.inicio && v.fim && v.fim < v.inicio)
    ctx.addIssue({
      code: "custom",
      path: ["fim"],
      message: "A previsão de conclusão deve ser posterior ao início",
    });
});
export type EtapaOperacao = z.infer<typeof etapaSchema>;
export type DocumentoOperacao = z.infer<typeof documentoSchema>;
export function comparativoViagem(v: Viagem) {
  const previsto = v.planejamento?.fim || andamento(v).previsao;
  const inicioPrevisto = v.planejamento?.inicio || null;
  const desvioInicio =
    inicioPrevisto && v.inicio_em ? diferencaDias(inicioPrevisto, v.inicio_em) : null;
  const desvioFim = previsto && v.conclusao_em ? diferencaDias(previsto, v.conclusao_em) : null;
  return { previsto, inicioPrevisto, desvioInicio, desvioFim };
}
