import { z } from "zod";
import type { ViagensDb, Viagem } from "./viagens-store.ts";
import type { AtorAuditoria } from "./auditoria.ts";
import type { Permissao } from "./equipe.ts";
import { REGRAS_AVISO, avisosViagem, versaoAvisos } from "./notificacoes.ts";
import { isForeignRequest, readJson } from "./request-security.ts";
const schema = z.object({
  regra: z.enum(REGRAS_AVISO),
  versao: z.string().max(100),
  tratado: z.boolean(),
});
export async function notificacoesApi(
  req: Request,
  db: ViagensDb,
  owner: string,
  id: string,
  admin: boolean,
  permissoes: Permissao[],
  ator: AtorAuditoria,
) {
  const reply = (b: unknown, s = 200) =>
    Response.json(b, { status: s, headers: { "Cache-Control": "no-store" } });
  if (!admin && !permissoes.includes("visualizar"))
    return reply({ erro: "Você não tem permissão para visualizar avisos." }, 403);
  if (req.method !== "POST") return reply({ erro: "Método inválido." }, 405);
  if (isForeignRequest(req)) return reply({ erro: "Origem inválida." }, 403);
  const body = await readJson(req, 2048);
  if (!body.ok) return reply({ erro: "Envio inválido." }, body.status);
  const c = schema.safeParse(body.data);
  if (!c.success) return reply({ erro: "Revise o aviso." }, 400);
  try {
    const [row] = await db.all<{ id: string; registro: string; updated_at: string }>(
      "SELECT id,registro,updated_at FROM viagens WHERE owner_id = ? AND id = ?",
      owner,
      id,
    );
    if (!row) return reply({ erro: "Viagem não encontrada." }, 404);
    const original = JSON.parse(row.registro) as Viagem;
    const v = { ...original, id: row.id, updated_at: row.updated_at };
    const agora = new Date();
    if (
      versaoAvisos(v, agora) !== c.data.versao ||
      !avisosViagem(v, agora).some((a) => a.regra === c.data.regra)
    )
      return reply({ erro: "Este aviso mudou ou deixou de existir. Atualize a central." }, 409);
    const existentes = original.notificacoes ?? [];
    if (
      c.data.tratado ===
      existentes.some(
        (m) => m.usuario === ator.id && m.regra === c.data.regra && m.versao === c.data.versao,
      )
    )
      return reply({ id });
    const notificacoes = existentes.filter(
      (m) => !(m.usuario === ator.id && m.regra === c.data.regra),
    );
    if (c.data.tratado)
      notificacoes.push({
        usuario: ator.id,
        regra: c.data.regra,
        versao: c.data.versao,
        tratado_em: agora.toISOString(),
      });
    const registro = JSON.stringify({ ...original, notificacoes });
    if (new TextEncoder().encode(registro).byteLength > 1_500_000)
      return reply({ erro: "Registro atingiu o limite de armazenamento." }, 413);
    // Tratar um aviso não altera a atualização operacional nem a auditoria da viagem.
    const n = await db.run(
      "UPDATE viagens SET registro = ? WHERE owner_id = ? AND id = ? AND registro = ?",
      registro,
      owner,
      id,
      row.registro,
    );
    return n
      ? reply({ id })
      : reply({ erro: "O registro mudou. Atualize a central antes de tentar novamente." }, 409);
  } catch {
    return reply({ erro: "Não foi possível atualizar o aviso." }, 500);
  }
}
