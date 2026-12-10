import { cadastrosBaseApi, obterDadosCadastro } from "./cadastros-base-store.ts";
import { montarCadastros, type OrigemCadastro } from "./cadastros.ts";
import { notificacoesApi } from "./notificacoes-store.ts";
import { avisosDaConta, type MarcadorAviso, type AvisoTratado } from "./notificacoes.ts";
import { registrarAuditoria, type AtorAuditoria, type EventoAuditoria } from "./auditoria.ts";
import type { Ocorrencia } from "./ocorrencias.ts";
import { ocorrenciasApi } from "./ocorrencias-store.ts";
import { importarViagens } from "./importacao-store.ts";
import { aplicarAcompanhamento, atualizacaoSchema, type RegistroAcompanhado } from "./acompanhamento-store.ts";
import type { AndamentoViagem } from "./acompanhamento.ts";
import { fusoViagem } from "./fusos.ts";
import type { Permissao } from "./equipe.ts";
import { isForeignRequest, readJson } from "./request-security.ts";
import { gerenciarCompartilhamento } from "./compartilhamentos.ts";
import { maskCpfForList, toRow, validarDocumentosDuplos, viagemSchema } from "./viagens.ts";

export type ViagemRow = ReturnType<typeof toRow>;
export type Viagem = ViagemRow & AndamentoViagem & { id: string; created_at: string; updated_at: string; ocorrencias?: Ocorrencia[]; ocorrencias_abertas?: number; prazo_ocorrencia?: string | null; auditoria?: EventoAuditoria[]; notificacoes?: MarcadorAviso[]; avisos_tratados?: AvisoTratado[] };
type Bind = string;

export type DbOperation = { sql: string; values: string[] };

export interface ViagensDb {
  batch?(operations: DbOperation[]): Promise<void>;
  all<T>(sql: string, ...values: Bind[]): Promise<T[]>;
  run(sql: string, ...values: Bind[]): Promise<number>;
}

type Stored = { id: string; registro: string; created_at: string; updated_at: string };
const columns = "id, registro, created_at, updated_at";

function unpack({ registro, ...metadata }: Stored): Viagem {
  return { ...JSON.parse(registro), ...metadata };
}

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function viagensApi(request: Request, db: ViagensDb, owner: string | null, admin: boolean, permissoes: Permissao[] = [], ator?: AtorAuditoria) {
  if (!owner) return reply({ erro: "Acesso restrito." }, 401);
  const autor: AtorAuditoria = ator ?? { id: "sistema", nome: admin ? "Administração" : "Equipe (sem identificação)", papel: admin ? "admin" : "equipe" };
  const url = new URL(request.url);
  if (url.pathname.startsWith("/api/cadastros-base")) return cadastrosBaseApi(request, db, owner, admin, permissoes);
  if (url.pathname === "/api/viagens/importacao") return importarViagens(request, db, owner, admin, autor);
  if (url.pathname === "/api/viagens/cadastros") {
    if (request.method !== "GET") return reply({ erro: "Método inválido." }, 405);
    if (!admin && !permissoes.includes("visualizar")) return reply({ erro: "Você não tem permissão para consultar cadastros." }, 403);
    try {
      const campos = ["mc", "base", "motorista_nome", "motorista_cpf", "motorista_tipo", "placa_cavalo", "placa_carreta", "balsa_empurrador", "capitao_nome", "porto"];
      const rows = await db.all<OrigemCadastro>(`SELECT id, updated_at, ${campos.map(c => `json_extract(registro, '$.${c}') AS ${c}`).join(", ")} FROM viagens WHERE owner_id = ? ORDER BY updated_at DESC`, owner);
      return reply(montarCadastros(rows));
    } catch { return reply({ erro: "Não foi possível consultar os cadastros." }, 500); }
  }
  const avisoRoute = /^\/api\/viagens\/([a-f0-9-]{36})\/avisos$/.exec(url.pathname);
  if (avisoRoute) return notificacoesApi(request, db, owner, avisoRoute[1]!, admin, permissoes, autor);
  const ocorrenciaRoute = /^\/api\/viagens\/([a-f0-9-]{36})\/ocorrencias$/.exec(url.pathname);
  if (ocorrenciaRoute) return ocorrenciasApi(request, db, owner, ocorrenciaRoute[1]!, admin, permissoes, autor);
  const route = /^\/api\/viagens(?:\/([a-f0-9-]{36})(\/compartilhamento)?)?$/.exec(url.pathname);
  if (!route) return reply({ erro: "Endereço inválido." }, 404);
  const id = route[1];

  const method = request.method;
  if (method !== "GET" && isForeignRequest(request)) {
    return reply({ erro: "Origem da operação inválida." }, 403);
  }

  try {
    if (id && route[2]) {
      if (!admin) return reply({ erro: "Somente administradores podem compartilhar viagens." }, 403);
      return await gerenciarCompartilhamento(request, db, owner, id);
    }
    if (method === "GET") {
      if (!admin && !permissoes.includes("visualizar")) return reply({ erro: "Você não tem permissão para visualizar viagens." }, 403);
      if (id) {
        const [trip] = await db.all<Stored>(
          `SELECT ${columns} FROM viagens WHERE owner_id = ? AND id = ?`, owner, id,
        );
        if (!trip) return reply(null);
        const record = unpack(trip);
        if (!admin && record.motorista_cpf) record.motorista_cpf = maskCpfForList(record.motorista_cpf);
        if (!admin) delete record.auditoria;
        record.avisos_tratados = avisosDaConta(record, autor.id);
        delete record.notificacoes;
        return reply(record);
      }
      const rows = await db.all<Stored>(
        `SELECT ${columns} FROM viagens WHERE owner_id = ? ORDER BY data DESC, created_at DESC`, owner,
      );
      return reply(rows.map((row) => {
        const trip = unpack(row);
        // Keep only the digits that the list is intended to display.
        if (trip.motorista_cpf) trip.motorista_cpf = maskCpfForList(trip.motorista_cpf);
        trip.avisos_tratados = avisosDaConta(trip, autor.id);
        delete trip.notificacoes;
        delete trip.acompanhamento;
        delete trip.auditoria;
        const abertas = (trip.ocorrencias ?? []).filter(o => !o.resolvida_em);
        trip.ocorrencias_abertas = abertas.length;
        trip.prazo_ocorrencia = abertas.map(o=>o.prazo).sort()[0] ?? null;
        delete trip.ocorrencias;
        return trip;
      }));
    }

    if ((method === "POST" && id) || (method !== "POST" && (!id || !["PUT", "PATCH", "DELETE"].includes(method)))) {
      return reply({ erro: "Operação indisponível." }, 405);
    }
    if (method === "DELETE" && id) {
      if (!admin) return reply({ erro: "Somente administradores podem excluir viagens." }, 403);
      await db.run("DELETE FROM viagens WHERE owner_id = ? AND id = ?", owner, id);
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }
    const podeVisualizar = permissoes.includes("visualizar");
    const permitido = (method === "POST" && permissoes.includes("cadastrar")) ||
      (method === "PATCH" && podeVisualizar && permissoes.includes("atualizar_status")) ||
      (method === "PUT" && podeVisualizar && permissoes.includes("editar_rota"));
    if (!admin && !permitido) {
      return reply({ erro: "Você não tem permissão para esta operação." }, 403);
    }
    const payload = await readJson(request, 32_768);
    if (!payload.ok) {
      const erro = payload.status === 413 ? "Cadastro excede o tamanho permitido." : "Formato de envio inválido.";
      return reply({ erro }, payload.status);
    }
    const input = payload.data;
    const instante = new Date();
    const now = instante.toISOString();
    if (method === "PATCH" && id) {
      const checked = atualizacaoSchema.safeParse(input);
      if (!checked.success) return reply({ erro: checked.error.issues[0]?.message ?? "Revise a atualização." }, 400);
      const update = checked.data;
      if (!admin && (update.acao === "prazo" || update.acao === "reabrir" || update.acao === "corrigir_inicio" || update.data_inicio !== undefined)) {
        return reply({ erro: "Somente a administração pode ajustar o prazo, a data de início ou reabrir uma viagem." }, 403);
      }
      const [current] = await db.all<Stored>(`SELECT ${columns} FROM viagens WHERE owner_id = ? AND id = ?`, owner, id);
      if (!current) return reply({ erro: "Viagem não encontrada." }, 404);
      const original: RegistroAcompanhado = JSON.parse(current.registro);
      let updated: RegistroAcompanhado;
      try {
        updated = aplicarAcompanhamento(original, update, admin);
      } catch (error) {
        return reply({ erro: (error as Error).message }, 400);
      }
      if (updated === original) return reply({ id });
      updated = registrarAuditoria(original, updated, autor, update.observacao ? "Atualização com observação: " + update.observacao : "Atualização de andamento", now);
      const changes = await db.run(
        "UPDATE viagens SET registro = ?, updated_at = ? WHERE owner_id = ? AND id = ? AND registro = ?",
        JSON.stringify(updated), now, owner, id, current.registro,
      );
      return changes ? reply({ id }) : reply({ erro: "A viagem foi atualizada por outra pessoa. Recarregue antes de tentar novamente." }, 409);
    }

    const checked = viagemSchema.safeParse(input);
    if (!checked.success) {
      return reply({ erro: checked.error.issues[0]?.message ?? "Revise os campos do cadastro." }, 400);
    }
    let dados = checked.data;
    const registrosRefs = id ? await db.all<Stored>(`SELECT ${columns} FROM viagens WHERE owner_id = ? AND id = ?`, owner, id) : [];
    const refsAnteriores = registrosRefs[0] ? JSON.parse(registrosRefs[0].registro) : {};
    if (method === "POST" || admin) {
      try {
        if (dados.motorista_cadastro_id && (method === "POST" || dados.motorista_cadastro_id !== refsAnteriores.motorista_cadastro_id)) { const m = await obterDadosCadastro(db, owner, dados.motorista_cadastro_id, "motorista"); if (m.tipo === "motorista") dados = { ...dados, motorista_nome: m.nome, motorista_tipo: m.vinculo, motorista_cpf: m.cpf }; }
        if (dados.veiculo_cadastro_id && (method === "POST" || dados.veiculo_cadastro_id !== refsAnteriores.veiculo_cadastro_id)) { const v = await obterDadosCadastro(db, owner, dados.veiculo_cadastro_id, "veiculo"); if (v.tipo === "veiculo") dados = { ...dados, placa_cavalo: v.cavalo, placa_carreta: v.carreta }; }
      } catch (e) { return reply({ erro: (e as Error).message }, 400); }
    }
    if (method === "PUT" && !admin && dados.veiculo_cadastro_id && dados.veiculo_cadastro_id !== refsAnteriores.veiculo_cadastro_id) {
      try { const veiculo = await obterDadosCadastro(db, owner, dados.veiculo_cadastro_id, "veiculo"); if (veiculo.tipo === "veiculo") dados = {...dados, placa_cavalo:veiculo.cavalo, placa_carreta:veiculo.carreta}; }
      catch(e) { return reply({erro:(e as Error).message},400); }
    }
    const row = toRow(dados);
    if (id) {
      const [current] = await db.all<Stored>(`SELECT ${columns} FROM viagens WHERE owner_id = ? AND id = ?`, owner, id);
      if (!current) return reply({ erro: "Viagem não encontrada." }, 404);
      const expected = (input as { versao?: unknown } | null)?.versao;
      if ((!admin || expected !== undefined) && expected !== current.updated_at) {
        return reply({ erro: "A viagem mudou desde que o formulário foi aberto. Recarregue antes de salvar." }, 409);
      }
      const original: RegistroAcompanhado & Pick<ViagemRow, "mc" | "mdf"> = JSON.parse(current.registro);
      if (!admin && ["planejamento", "etapas", "documentos"].some(k => Object.hasOwn(input as object,k) && JSON.stringify((row as Record<string,unknown>)[k]) !== JSON.stringify((original as Record<string,unknown>)[k]))) return reply({ erro: "Somente a administração pode alterar planejamento, etapas e documentos." }, 403);
      const documentos = validarDocumentosDuplos(row, original);
      if (documentos) return reply({ erro: documentos.mensagem }, 400);
      if (!admin && (
        (row.motorista_cadastro_id && row.motorista_cadastro_id !== original["motorista_cadastro_id"]) ||
        checked.data.motorista_cpf ||
        row.status_viagem !== original.status_viagem ||
        (row.prazo_dias !== undefined && row.prazo_dias !== (original.prazo_dias ?? null))
      )) {
        return reply({ erro: "A edição da rota não permite alterar CPF, status ou prazo." }, 403);
      }
      const fuso = row.fuso_horario === undefined ? fusoViagem(original) : row.fuso_horario || fusoViagem(row);
      if (original.inicio_em && row.fuso_horario !== undefined && fuso !== fusoViagem(original)) {
        return reply({ erro: "O fuso horário deve ser definido antes de iniciar a viagem." }, 400);
      }
      let updated: RegistroAcompanhado = { ...original, ...row, fuso_horario: original.inicio_em ? fusoViagem(original) : fuso };
      if (!admin) updated["motorista_cpf"] = original["motorista_cpf"];
      try {
        if (row.prazo_dias !== undefined && row.prazo_dias !== (original.prazo_dias ?? null)) {
          if (row.prazo_dias === null) {
            if (original.inicio_em) return reply({ erro: "Uma viagem iniciada precisa manter o prazo em dias." }, 400);
          } else {
            updated.prazo_dias = original.prazo_dias ?? null;
            updated.status_viagem = original.status_viagem;
            updated = aplicarAcompanhamento(updated, { acao: "prazo", prazo_dias: row.prazo_dias }, admin);
          }
        }
        if (row.status_viagem !== original.status_viagem) {
          updated.status_viagem = original.status_viagem;
          updated = aplicarAcompanhamento(updated, { status_viagem: row.status_viagem }, admin);
        }
      } catch (error) {
        return reply({ erro: (error as Error).message }, 400);
      }
      updated = registrarAuditoria(original, updated, autor, "Edição da viagem", now);
      const changes = await db.run(
        "UPDATE viagens SET data = ?, registro = ?, updated_at = ? WHERE owner_id = ? AND id = ? AND registro = ?",
        row.data, JSON.stringify(updated), now, owner, id, current.registro,
      );
      return changes ? reply({ id }) : reply({ erro: "A viagem foi atualizada por outra pessoa. Recarregue antes de tentar novamente." }, 409);
    }

    if (!admin && (row.planejamento || row.etapas?.length || row.documentos?.length)) return reply({ erro: "Somente a administração pode cadastrar planejamento, etapas e documentos." }, 403);
    if (!admin && !permissoes.includes("atualizar_status") && (row.status_viagem !== "Aguardando" || row.prazo_dias != null)) {
      return reply({ erro: "O acesso somente para cadastro deve criar a viagem como Aguardando e sem prazo." }, 403);
    }
    const documentos = validarDocumentosDuplos(row);
    if (documentos) return reply({ erro: documentos.mensagem }, 400);
    let createdRecord: RegistroAcompanhado = { ...row, fuso_horario: row.fuso_horario || fusoViagem(row) };
    if (row.status_viagem !== "Aguardando") {
      createdRecord.status_viagem = "Aguardando";
      try {
        createdRecord = aplicarAcompanhamento(
          createdRecord, { status_viagem: row.status_viagem }, admin, instante, row.data,
        );
      } catch (error) {
        return reply({ erro: (error as Error).message }, 400);
      }
    }
    createdRecord = registrarAuditoria(null, createdRecord, autor, "Cadastro da viagem", now);
    const created = crypto.randomUUID();
    await db.run(
      "INSERT INTO viagens (id, owner_id, data, registro, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      created, owner, row.data, JSON.stringify(createdRecord), now, now,
    );
    return reply({ id: created }, 201);
  } catch {
    return reply({ erro: "Não foi possível acessar o banco de viagens. Tente novamente." }, 500);
  }
}
