import { registrarAuditoria, type AtorAuditoria } from "./auditoria.ts";
import type { ViagensDb } from "./viagens-store.ts";
import { viagemSchema, toRow, validarDocumentosDuplos } from "./viagens.ts";
import { dataValida } from "./acompanhamento.ts";
import { chaveMc } from "./importacao.ts";
import { isForeignRequest, readJson } from "./request-security.ts";
export async function importarViagens(
  request: Request,
  db: ViagensDb,
  owner: string,
  admin: boolean,
  ator: AtorAuditoria = { id: "administracao", nome: "Administração", papel: "admin" },
) {
  const resposta = (erro: string, status: number) => Response.json({ erro }, { status });
  if (!admin) return resposta("Somente a administração pode importar planilhas.", 403);
  if (request.method !== "POST") return resposta("Método inválido.", 405);
  if (isForeignRequest(request)) return resposta("Origem inválida.", 403);
  const payload = await readJson(request, 262144);
  if (!payload.ok) return resposta("Arquivo inválido ou muito grande.", payload.status);
  const forms = (payload.data as { viagens?: unknown })?.viagens;
  if (!Array.isArray(forms) || !forms.length || forms.length > 20)
    return resposta("Envie de 1 a 20 viagens por lote.", 400);
  const rows = [];
  const vistos = new Set<string>();
  for (const form of forms) {
    const c = viagemSchema.safeParse(form);
    if (!c.success) return resposta("Revise os campos do lote.", 400);
    if (
      !dataValida(c.data.data) ||
      c.data.status_viagem !== "Aguardando" ||
      c.data.prazo_dias ||
      c.data.etapas?.length ||
      c.data.documentos?.length ||
      c.data.planejamento
    )
      return resposta(
        "Importação cria apenas cadastros aguardando, sem planejamento ou andamento.",
        400,
      );
    if (validarDocumentosDuplos(c.data)) return resposta("Revise os documentos duplos.", 400);
    const key = chaveMc(c.data.mc);
    if (vistos.has(key)) return resposta("MC duplicado no lote.", 409);
    vistos.add(key);
    rows.push(toRow(c.data));
  }
  try {
    const now = new Date().toISOString();
    // Uma instrução SQL torna cada lote indivisível e revalida os MCs no momento da gravação.
    const sql = `WITH novos(id,data,registro,chave) AS (VALUES ${rows.map(() => "(?,?,?,?)").join(",")}) INSERT INTO viagens (id,owner_id,data,registro,created_at,updated_at) SELECT id,?,data,registro,?,? FROM novos WHERE NOT EXISTS (SELECT 1 FROM viagens v JOIN novos n ON upper(replace(replace(replace(replace(trim(json_extract(v.registro,'$.mc')),' ',''),char(9),''),char(10),''),char(13),''))=n.chave WHERE v.owner_id=?)`;
    const values = rows.flatMap((r) => [
      crypto.randomUUID(),
      r.data,
      JSON.stringify(registrarAuditoria(null, { ...r, mc: chaveMc(r.mc) }, ator, "Cadastro por importação CSV", now)),
      chaveMc(r.mc),
    ]);
    const changes = await db.run(sql, ...values, owner, now, now, owner);
    if (changes !== rows.length)
      return resposta("Um MC já foi cadastrado. Atualize a prévia antes de continuar.", 409);
    return Response.json({ importadas: changes }, { status: 201 });
  } catch {
    return resposta(
      "Não foi possível importar o lote. Atualize a lista antes de tentar novamente.",
      500,
    );
  }
}
