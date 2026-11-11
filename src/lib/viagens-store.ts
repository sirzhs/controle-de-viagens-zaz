import type { Permissao } from "./equipe.ts";
import { isForeignRequest, readJson } from "./request-security.ts";
import { gerenciarCompartilhamento } from "./compartilhamentos.ts";
import { STATUS_VIAGEM, maskCpfForList, toRow, viagemSchema } from "./viagens.ts";

export type ViagemRow = ReturnType<typeof toRow>;
export type Viagem = ViagemRow & { id: string; created_at: string; updated_at: string };
type Bind = string;

export interface ViagensDb {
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

export async function viagensApi(request: Request, db: ViagensDb, owner: string | null, admin: boolean, permissoes: Permissao[] = []) {
  if (!owner) return reply({ erro: "Acesso restrito." }, 401);
  const url = new URL(request.url);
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
        return reply(record);
      }
      const rows = await db.all<Stored>(
        `SELECT ${columns} FROM viagens WHERE owner_id = ? ORDER BY data DESC, created_at DESC`, owner,
      );
      return reply(rows.map((row) => {
        const trip = unpack(row);
        // Keep only the digits that the list is intended to display.
        if (trip.motorista_cpf) trip.motorista_cpf = maskCpfForList(trip.motorista_cpf);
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
    if (!admin && !((method === "POST" && permissoes.includes("cadastrar")) ||
      (method === "PATCH" && permissoes.includes("visualizar") && permissoes.includes("atualizar_status")))) {
      return reply({ erro: "Você não tem permissão para esta operação." }, 403);
    }
    const payload = await readJson(request, 16_384);
    if (!payload.ok) {
      const erro = payload.status === 413 ? "Cadastro excede o tamanho permitido." : "Formato de envio inválido.";
      return reply({ erro }, payload.status);
    }
    const input = payload.data;
    const now = new Date().toISOString();
    if (method === "PATCH" && id) {
      const status = (input as { status_viagem?: (typeof STATUS_VIAGEM)[number] } | null)?.status_viagem;
      if (!status || !STATUS_VIAGEM.includes(status)) return reply({ erro: "Status de viagem inválido." }, 400);
      const changes = await db.run(
        "UPDATE viagens SET registro = json_set(registro, '$.status_viagem', ?), updated_at = ? WHERE owner_id = ? AND id = ?",
        status, now, owner, id,
      );
      return changes ? reply({ id }) : reply({ erro: "Viagem não encontrada." }, 404);
    }

    const checked = viagemSchema.safeParse(input);
    if (!checked.success) {
      return reply({ erro: checked.error.issues[0]?.message ?? "Revise os campos do cadastro." }, 400);
    }
    const row = toRow(checked.data);
    if (id) {
      const changes = await db.run(
        "UPDATE viagens SET data = ?, registro = ?, updated_at = ? WHERE owner_id = ? AND id = ?",
        row.data, JSON.stringify(row), now, owner, id,
      );
      return changes ? reply({ id }) : reply({ erro: "Viagem não encontrada." }, 404);
    }

    const created = crypto.randomUUID();
    await db.run(
      "INSERT INTO viagens (id, owner_id, data, registro, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      created, owner, row.data, JSON.stringify(row), now, now,
    );
    return reply({ id: created }, 201);
  } catch {
    return reply({ erro: "Não foi possível acessar o banco de viagens. Tente novamente." }, 500);
  }
}
