import { cadastroBaseSchema, chaveCadastro } from "./cadastros-base.ts";
import { prepararCadastrosBase, type CadastroBaseRow } from "./cadastros-base-store.ts";
import { marcadorAvisoSchema } from "./notificacoes.ts";
import { ocorrenciaSchema } from "./ocorrencias.ts";
import { eventoAuditoriaSchema } from "./auditoria.ts";
import { z } from "zod";
import { documentoValido, permissoesValidas } from "./equipe.ts";
import { dataValida } from "./acompanhamento.ts";
import { STATUS_VIAGEM, toRow, viagemSchema } from "./viagens.ts";
import { isForeignRequest, readJson } from "./request-security.ts";
import type { ViagensDb, DbOperation } from "./viagens-store.ts";

export const backupMaxBytes = 8 * 1024 * 1024;
const data = z.string().refine(dataValida);
const registroMaxBytes = 1_800_000;
const timestamp = z
  .string()
  .max(40)
  .refine((value) => Number.isFinite(Date.parse(value)));
const evento = z.object({
  id: z.string().uuid(),
  dia: data,
  registrado_em: timestamp,
  status: z.enum(STATUS_VIAGEM),
  tipo: z.enum(["inicio", "status", "observacao", "prazo", "reabertura", "correcao_inicio"]),
  observacao: z.string().max(500),
  inicio_anterior: data.optional(),
  inicio_corrigido: data.optional(),
  prazo_dias: z.number().int().min(1).max(730).nullable(),
}).refine((event) => event.tipo !== "correcao_inicio" || !!(event.inicio_anterior && event.inicio_corrigido));
const acompanhamento = z.object({
  inicio_em: data.nullable().optional(),
  conclusao_em: data.nullable().optional(),
  acompanhamento: z.array(evento).optional(),
});
const viagemBackup = z.object({
  id: z.string().uuid(),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  registro: z.record(z.string(), z.unknown()),
  created_at: timestamp,
  updated_at: timestamp,
});
const usuarioBackup = z.object({
  documento: z.string().refine((value) => documentoValido(value) === value),
  nome: z.string().trim().min(1).max(120),
  permissoes: z.unknown().refine(permissoesValidas),
});
const cadastroBaseBackup = z.object({ id:z.string().uuid(), tipo:z.enum(["motorista","veiculo"]), chave:z.string().max(100), registro:cadastroBaseSchema, created_at:timestamp, updated_at:timestamp }).refine(c=>c.tipo===c.registro.tipo && c.chave===chaveCadastro(c.registro));
const envelope = z.object({
  formato: z.literal("controle-de-viagens-zaz"),
  versao: z.literal(1),
  criado_em: timestamp,
  viagens: z.array(viagemBackup).max(10_000),
  usuarios: z.array(usuarioBackup).max(10_000),
  cadastros_base: z.array(cadastroBaseBackup).max(10000).optional(),
});
export type Backup = z.output<typeof envelope>;

function reply(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

function validarBackup(input: unknown, adminId: string): Backup {
  const result = envelope.safeParse(input);
  if (!result.success) throw new Error("Arquivo de backup inválido ou de uma versão incompatível.");
  const backup = result.data;
  const ids = new Set<string>();
  for (const trip of backup.viagens) {
    if (ids.has(trip.id)) throw new Error("O arquivo contém viagens duplicadas.");
    ids.add(trip.id);
    const form = { ...trip.registro };
    for (const [key, value] of Object.entries(form))
      if (value === null && key !== "prazo_dias") delete form[key];
    const base = viagemSchema.safeParse(form);
    const tracking = acompanhamento.safeParse(trip.registro);
    const extras = z.object({ notificacoes: z.array(marcadorAvisoSchema).max(10000).optional(), ocorrencias: z.array(ocorrenciaSchema).max(100).optional(), auditoria: z.array(eventoAuditoriaSchema).max(10000).optional() }).safeParse(trip.registro);
    if (!base.success || !tracking.success || !extras.success || base.data.data !== trip.data) {
      throw new Error("O arquivo contém uma viagem com dados inválidos.");
    }
    if (
      tracking.data.inicio_em &&
      tracking.data.conclusao_em &&
      tracking.data.conclusao_em < tracking.data.inicio_em
    ) {
      throw new Error("O arquivo contém uma conclusão anterior ao início.");
    }
    trip.registro = { ...trip.registro, ...toRow(base.data), ...tracking.data, ...extras.data };
  }
  ids.clear();
  const chavesBase = new Set<string>();
  for (const c of backup.cadastros_base ?? []) { const k=c.tipo+":"+c.chave; if(ids.has(c.id)||chavesBase.has(k))throw new Error("O arquivo contém cadastros base duplicados.");ids.add(c.id);chavesBase.add(k); }
  ids.clear();
  for (const user of backup.usuarios) {
    if (user.documento === adminId || ids.has(user.documento))
      throw new Error("O arquivo contém usuários duplicados ou um documento reservado.");
    ids.add(user.documento);
  }
  return backup;
}

function lotes<T>(rows: T[]): T[][] {
  const encoder = new TextEncoder();
  const max = registroMaxBytes;
  const result: T[][] = [];
  let current: T[] = [];
  let size = 2;
  for (const row of rows) {
    const bytes = encoder.encode(JSON.stringify(row)).byteLength + 1;
    if (bytes > max) throw new Error("Um registro excede o limite de restauração.");
    if (size + bytes > max) {
      result.push(current);
      current = [];
      size = 2;
    }
    current.push(row);
    size += bytes;
  }
  if (current.length) result.push(current);
  return result;
}

export async function backupApi(
  request: Request,
  db: ViagensDb,
  owner: string,
  admin: boolean,
  adminId: string,
  userOwner = owner,
) {
  if (!admin)
    return reply({ erro: "Somente a administração pode gerenciar backups e zerar os dados." }, 403);
  const { pathname } = new URL(request.url);
  try {
    if (request.method === "POST" && pathname === "/api/backup/zerar") {
      if (isForeignRequest(request)) return reply({ erro: "Origem da operação inválida." }, 403);
      const payload = await readJson(request, 1024);
      if (!payload.ok) return reply({ erro: "Confirmação inválida." }, payload.status);
      const body = payload.data as { confirmar?: unknown } | null;
      if (body?.confirmar !== "APAGAR VIAGENS")
        return reply({ erro: "Digite APAGAR VIAGENS para confirmar a exclusão definitiva." }, 400);
      if (!db.batch)
        return reply({ erro: "A exclusão transacional ainda não está disponível." }, 503);
      await db.batch([
        {
          sql: "DELETE FROM viagem_compartilhamentos WHERE viagem_id IN (SELECT id FROM viagens WHERE owner_id = ?)",
          values: [owner],
        },
        { sql: "DELETE FROM viagens WHERE owner_id = ?", values: [owner] },
      ]);
      return reply({ zerado: true });
    }
    if (request.method === "GET" && pathname === "/api/backup") {
      await prepararCadastrosBase(db);
      const cadastrosBase = await db.all<CadastroBaseRow>("SELECT * FROM viagem_cadastros_base WHERE owner_id=?",owner);
      const rows = await db.all<{ tipo: string; conteudo: string }>(
        `SELECT 'viagem' AS tipo, json_object('id', id, 'data', data, 'registro', json(registro),
          'created_at', created_at, 'updated_at', updated_at) AS conteudo FROM viagens WHERE owner_id = ?
         UNION ALL
         SELECT 'usuario' AS tipo, json_object('documento', documento, 'nome', nome,
          'permissoes', json(permissoes)) AS conteudo FROM viagem_usuarios WHERE owner_id = ?`,
        owner,
        userOwner,
      );
      const backup = {
        cadastros_base: cadastrosBase.map(({id,tipo,chave,registro,created_at,updated_at})=>({id,tipo,chave,registro:JSON.parse(registro),created_at,updated_at})),
        formato: "controle-de-viagens-zaz",
        versao: 1,
        criado_em: new Date().toISOString(),
        viagens: rows.filter((row) => row.tipo === "viagem").map((row) => JSON.parse(row.conteudo)),
        usuarios: rows
          .filter((row) => row.tipo === "usuario")
          .map((row) => JSON.parse(row.conteudo)),
      };
      const body = JSON.stringify(backup);
      if (
        new TextEncoder().encode(body).byteLength > backupMaxBytes ||
        rows.some(
          (row) => new TextEncoder().encode(row.conteudo).byteLength + 1 > registroMaxBytes,
        ) ||
        backup.viagens.length > 10_000 ||
        backup.usuarios.length > 10_000 || backup.cadastros_base.length > 10000
      ) {
        return reply(
          {
            erro: "A base excede o limite do backup pelo painel. Use a exportação completa do D1 na Cloudflare.",
          },
          413,
        );
      }
      return new Response(body, {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          "Content-Disposition": 'attachment; filename="backup-controle-de-viagens-zaz.json"',
        },
      });
    }
    if (
      request.method !== "POST" ||
      !["/api/backup/validar", "/api/backup/restaurar"].includes(pathname)
    ) {
      return reply({ erro: "Operação indisponível." }, 405);
    }
    if (isForeignRequest(request)) return reply({ erro: "Origem da operação inválida." }, 403);
    const payload = await readJson(request, backupMaxBytes + 1024);
    if (!payload.ok) return reply({ erro: "Arquivo inválido ou acima de 8 MB." }, payload.status);
    const body = payload.data as {
      backup?: unknown;
      substituir?: unknown;
      confirmar?: unknown;
    } | null;
    let backup: Backup;
    try {
      backup = validarBackup(body?.backup, adminId);
    } catch (error) {
      return reply({ erro: (error as Error).message }, 400);
    }

    const [trips, users] = await Promise.all([
      db.all<{ total: number }>(
        "SELECT count(*) AS total FROM viagens WHERE owner_id = ? AND id IN (SELECT value FROM json_each(?))",
        owner,
        JSON.stringify(backup.viagens.map((row) => row.id)),
      ),
      db.all<{ total: number }>(
        "SELECT count(*) AS total FROM viagem_usuarios WHERE owner_id = ? AND documento IN (SELECT value FROM json_each(?))",
        userOwner,
        JSON.stringify(backup.usuarios.map((row) => row.documento)),
      ),
    ]);
    const preview = {
      criado_em: backup.criado_em,
      viagens: backup.viagens.length,
      usuarios: backup.usuarios.length,
      cadastros_base: backup.cadastros_base?.length ?? 0,
      viagens_existentes: trips[0]?.total ?? 0,
      usuarios_existentes: users[0]?.total ?? 0,
    };
    if (pathname === "/api/backup/validar") return reply(preview);
    if (body?.confirmar !== true || typeof body.substituir !== "boolean")
      return reply({ erro: "Confirme a restauração e a opção de registros existentes." }, 400);
    if (!db.batch)
      return reply({ erro: "A restauração transacional ainda não está disponível." }, 503);

    await prepararCadastrosBase(db);
    const destinoBase = await db.all<CadastroBaseRow>("SELECT * FROM viagem_cadastros_base WHERE owner_id=?",owner);
    const redirecionar = new Map<string,string>();
    for (const c of backup.cadastros_base ?? []) { const existente = destinoBase.find(d=>d.tipo===c.tipo&&d.chave===c.chave); if(existente) {redirecionar.set(c.id,existente.id);c.id=existente.id;} }
    for (const t of backup.viagens) for (const campo of ["motorista_cadastro_id","veiculo_cadastro_id"]) { const id=t.registro[campo];if(typeof id==="string"&&redirecionar.has(id))t.registro[campo]=redirecionar.get(id); }
    const now = new Date().toISOString();
    const operations: DbOperation[] = [];
    const substituir = body.substituir;
    for (const chunk of lotes(backup.cadastros_base ?? [])) operations.push({sql:`INSERT INTO viagem_cadastros_base(id,owner_id,tipo,chave,registro,created_at,updated_at) SELECT json_extract(value,'$.id'),?,json_extract(value,'$.tipo'),json_extract(value,'$.chave'),json_extract(value,'$.registro'),json_extract(value,'$.created_at'),? FROM json_each(?) WHERE 1 ON CONFLICT(id) ${substituir ? "DO UPDATE SET registro=excluded.registro, updated_at=excluded.updated_at WHERE viagem_cadastros_base.owner_id=excluded.owner_id" : "DO NOTHING"}`,values:[owner,now,JSON.stringify(chunk)]});
    for (const chunk of lotes(backup.viagens)) {
      operations.push({
        sql: `INSERT INTO viagens (id, owner_id, data, registro, created_at, updated_at)
          SELECT json_extract(value, '$.id'), ?, json_extract(value, '$.data'),
            json_extract(value, '$.registro'), json_extract(value, '$.created_at'), ?
          FROM json_each(?) WHERE 1 ON CONFLICT(id) ${
            substituir
              ? "DO UPDATE SET data = excluded.data, registro = excluded.registro, updated_at = excluded.updated_at WHERE viagens.owner_id = excluded.owner_id"
              : "DO NOTHING"
          }`,
        values: [owner, now, JSON.stringify(chunk)],
      });
    }
    for (const chunk of lotes(
      backup.usuarios.map((row) => ({ ...row, versao: crypto.randomUUID() })),
    )) {
      operations.push({
        sql: `INSERT INTO viagem_usuarios (owner_id, documento, nome, permissoes, versao)
          SELECT ?, json_extract(value, '$.documento'), json_extract(value, '$.nome'),
            json_extract(value, '$.permissoes'), json_extract(value, '$.versao')
          FROM json_each(?) WHERE 1 ON CONFLICT(owner_id, documento) ${
            substituir
              ? "DO UPDATE SET nome = excluded.nome, permissoes = excluded.permissoes, ativo = 0, senha_hash = NULL, versao = excluded.versao"
              : "DO NOTHING"
          }`,
        values: [userOwner, JSON.stringify(chunk)],
      });
    }
    if (operations.length > 40)
      return reply({ erro: "O arquivo excede o limite de operações da restauração." }, 413);
    if (operations.length) await db.batch(operations);
    return reply({ restaurado: true });
  } catch {
    return reply({ erro: "Não foi possível concluir a operação de backup. Tente novamente." }, 500);
  }
}
