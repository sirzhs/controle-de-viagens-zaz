import { z } from "zod";
import { maskCpfForList } from "./viagens.ts";
export type AtorAuditoria = { id: string; nome: string; papel: "admin" | "equipe" };
export type Alteracao = { campo: string; antes: string; depois: string };
export const eventoAuditoriaSchema = z.object({
  id: z.string().uuid(),
  em: z.string().datetime(),
  ator: z.object({
    id: z.string().max(100),
    nome: z.string().max(120),
    papel: z.enum(["admin", "equipe"]),
  }),
  acao: z.string().max(1200),
  alteracoes: z
    .array(
      z.object({
        campo: z.string().max(100),
        antes: z.string().max(32768),
        depois: z.string().max(32768),
      }),
    )
    .max(200),
  operacao_id: z.string().uuid().optional(),
});
export type EventoAuditoria = z.infer<typeof eventoAuditoriaSchema>;
export const CAMPOS_AUDITORIA: Record<string, string> = {
  data: "Data do cadastro",
  tipo_mc: "Tipo MC",
  mc: "MC",
  mdf: "MDF",
  awb: "AWB / código de rastreio aéreo",
  placa_cavalo: "Placa do cavalo",
  placa_carreta: "Placa da carreta",
  motorista_nome: "Motorista",
  motorista_cpf: "CPF (mascarado)",
  motorista_tipo: "Tipo de motorista",
  contrato: "Contrato",
  ciot: "CIOT",
  status_ciot: "Situação CIOT",
  modal: "Modal",
  via_uf: "Origem",
  trecho: "Trecho",
  fuso_horario: "Fuso horário",
  prazo_dias: "Prazo em dias",
  status_viagem: "Status",
  balsa_empurrador: "Balsa / Empurrador",
  capitao_nome: "Capitão",
  porto: "Porto",
  base: "Base",
  planejamento: "Planejamento",
  etapas: "Etapas multimodais",
  documentos: "Referências de documentos",
  inicio_em: "Início registrado",
  conclusao_em: "Conclusão registrada",
  ocorrencias: "Ocorrências",
};
function texto(campo: string, v: unknown) {
  if (campo === "motorista_cpf") return maskCpfForList(typeof v === "string" ? v : null);
  if (v === undefined || v === null || v === "") return "—";
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}
export function registrarAuditoria<T extends Record<string, unknown>>(
  anterior: Record<string, unknown> | null,
  proximo: T,
  ator: AtorAuditoria,
  acao: string,
  em = new Date().toISOString(),
  operacaoId?: string,
): T & { auditoria: EventoAuditoria[] } {
  const alteracoes = anterior
    ? Object.keys(CAMPOS_AUDITORIA)
        .filter(
          (k) =>
            k !== "ocorrencias" &&
            JSON.stringify(anterior[k] ?? null) !== JSON.stringify(proximo[k] ?? null),
        )
        .map((k) => ({ campo: k, antes: texto(k, anterior[k]), depois: texto(k, proximo[k]) }))
    : [];
  if (anterior) {
    const antes = (anterior["ocorrencias"] ?? []) as { id: string }[];
    const depois = (proximo["ocorrencias"] ?? []) as { id: string }[];
    for (const id of new Set([...antes, ...depois].map((o) => o.id))) {
      const a = antes.find((o) => o.id === id),
        b = depois.find((o) => o.id === id);
      if (JSON.stringify(a) !== JSON.stringify(b))
        alteracoes.push({
          campo: "ocorrencias." + id,
          antes: texto("ocorrencias", a),
          depois: texto("ocorrencias", b),
        });
    }
  }
  const evento: EventoAuditoria = {
    id: crypto.randomUUID(),
    em,
    ator,
    acao,
    alteracoes,
    ...(operacaoId ? { operacao_id: operacaoId } : {}),
  };
  const historico = (anterior?.["auditoria"] ?? []) as EventoAuditoria[];
  const registro = { ...proximo, auditoria: [...historico, evento] };
  if (new TextEncoder().encode(JSON.stringify(registro)).byteLength > 1_500_000)
    throw new Error(
      "O histórico desta viagem atingiu o limite de armazenamento. Contate a administração para arquivamento.",
    );
  return registro;
}
