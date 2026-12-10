import type { ViagensDb } from "./viagens-store.ts";
import { acaoOcorrenciaSchema, type Ocorrencia } from "./ocorrencias.ts";
import { registrarAuditoria, type AtorAuditoria, type EventoAuditoria } from "./auditoria.ts";
import { readJson, isForeignRequest } from "./request-security.ts";
import type { Permissao } from "./equipe.ts";
export async function ocorrenciasApi(
  req: Request,
  db: ViagensDb,
  owner: string,
  id: string,
  admin: boolean,
  permissoes: Permissao[],
  ator: AtorAuditoria,
) {
  const reply = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (!admin && !(permissoes.includes("visualizar") && permissoes.includes("atualizar_status")))
    return reply({ erro: "Você não tem permissão para gerenciar ocorrências." }, 403);
  if (req.method !== "POST") return reply({ erro: "Método inválido." }, 405);
  if (isForeignRequest(req)) return reply({ erro: "Origem inválida." }, 403);
  const body = await readJson(req, 8192);
  if (!body.ok) return reply({ erro: "Envio inválido ou muito grande." }, body.status);
  const parsed = acaoOcorrenciaSchema.safeParse(body.data);
  if (!parsed.success)
    return reply({ erro: parsed.error.issues[0]?.message ?? "Revise a ocorrência." }, 400);
  const input = parsed.data;
  if (input.acao === "reabrir" && !admin)
    return reply({ erro: "Somente a administração pode reabrir ocorrências." }, 403);
  try {
    const [row] = await db.all<{ registro: string }>(
      "SELECT registro FROM viagens WHERE owner_id = ? AND id = ?",
      owner,
      id,
    );
    if (!row) return reply({ erro: "Viagem não encontrada." }, 404);
    const original = JSON.parse(row.registro) as Record<string, unknown> & {
      ocorrencias?: Ocorrencia[];
      auditoria?: EventoAuditoria[];
    };
    if (original.auditoria?.some((e) => e.operacao_id === input.operacao_id)) return reply({ id });
    const ocorrencias = [...(original.ocorrencias ?? [])];
    const em = new Date().toISOString();
    let acao = "";
    if (input.acao === "criar") {
      if (ocorrencias.length >= 100)
        return reply({ erro: "Limite de 100 ocorrências por viagem atingido." }, 400);
      ocorrencias.push({
        id: crypto.randomUUID(),
        tipo: input.tipo,
        descricao: input.descricao,
        responsavel: input.responsavel,
        prazo: input.prazo,
        criada_em: em,
        criada_por: ator.nome,
        resolucao: "",
        resolvida_em: null,
        resolvida_por: "",
      });
      acao = "Abertura de ocorrência";
    } else {
      const i = ocorrencias.findIndex((o) => o.id === input.id);
      if (i < 0) return reply({ erro: "Ocorrência não encontrada." }, 404);
      const o = ocorrencias[i]!;
      if (input.acao === "resolver") {
        if (o.resolvida_em) return reply({ erro: "Esta ocorrência já está resolvida." }, 409);
        ocorrencias[i] = {
          ...o,
          resolucao: input.resolucao,
          resolvida_em: em,
          resolvida_por: ator.nome,
        };
        acao = "Resolução de ocorrência";
      } else {
        if (!o.resolvida_em) return reply({ erro: "Esta ocorrência já está aberta." }, 409);
        ocorrencias[i] = { ...o, resolucao: "", resolvida_em: null, resolvida_por: "" };
        acao = "Reabertura de ocorrência: " + input.motivo;
      }
    }
    const updated = registrarAuditoria(
      original,
      { ...original, ocorrencias },
      ator,
      acao,
      em,
      input.operacao_id,
    );
    const n = await db.run(
      "UPDATE viagens SET registro = ?, updated_at = ? WHERE owner_id = ? AND id = ? AND registro = ?",
      JSON.stringify(updated),
      em,
      owner,
      id,
      row.registro,
    );
    return n
      ? reply({ id })
      : reply(
          { erro: "A viagem foi atualizada por outra pessoa. Recarregue e tente novamente." },
          409,
        );
  } catch {
    return reply(
      { erro: "Não foi possível salvar a ocorrência. Recarregue antes de tentar novamente." },
      500,
    );
  }
}
