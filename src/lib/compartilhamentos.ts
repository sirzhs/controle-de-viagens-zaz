import { digest, hex } from "./acesso.ts";
import type { Viagem, ViagensDb } from "./viagens-store.ts";

export type ViagemCompartilhada = Pick<
  Viagem,
  "mc" | "data" | "via_uf" | "trecho" | "status_viagem" | "prazo_dias" | "inicio_em" | "conclusao_em" | "fuso_horario"
> & { modal: Viagem["modal"] | null };
export type Compartilhamento = { expiresAt: string };
export const consultaCompartilhadaPath = "/api/compartilhamento";
const validadeMs = 7 * 24 * 60 * 60 * 1000;

function reply(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

export async function gerenciarCompartilhamento(
  request: Request,
  db: ViagensDb,
  owner: string,
  id: string,
) {
  const now = new Date().toISOString();
  switch (request.method) {
    case "GET": {
      const [link] = await db.all<Compartilhamento>(
        `SELECT c.expires_at AS expiresAt
         FROM viagem_compartilhamentos c JOIN viagens v ON v.id = c.viagem_id
         WHERE v.owner_id = ? AND v.id = ? AND c.expires_at > ?`,
        owner,
        id,
        now,
      );
      return reply(link ?? null);
    }
    case "POST": {
      const token = hex(crypto.getRandomValues(new Uint8Array(32)));
      const expiresAt = new Date(Date.now() + validadeMs).toISOString();
      const changes = await db.run(
        `INSERT INTO viagem_compartilhamentos (viagem_id, token_hash, expires_at)
         SELECT id, ?, ? FROM viagens WHERE owner_id = ? AND id = ?
         ON CONFLICT(viagem_id) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at`,
        await digest(token),
        expiresAt,
        owner,
        id,
      );
      return changes
        ? reply({ token, expiresAt }, 201)
        : reply({ erro: "Viagem não encontrada." }, 404);
    }
    case "DELETE":
      await db.run(
        `DELETE FROM viagem_compartilhamentos
         WHERE viagem_id = (SELECT id FROM viagens WHERE owner_id = ? AND id = ?)`,
        owner,
        id,
      );
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    default:
      return reply({ erro: "Operação indisponível." }, 405);
  }
}

export async function consultarCompartilhamento(request: Request, db: ViagensDb, owner: string) {
  if (request.method !== "GET") return reply({ erro: "Operação indisponível." }, 405);
  const indisponivel = () => reply({ erro: "Link inválido, expirado ou revogado." }, 404);
  const token = request.headers.get("X-Viagem-Token");
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return indisponivel();

  try {
    const [viagem] = await db.all<Omit<ViagemCompartilhada, "trecho"> & { trecho: string }>(
      `SELECT v.data, json_extract(v.registro, '$.mc') AS mc,
              json_extract(v.registro, '$.via_uf') AS via_uf,
              json_extract(v.registro, '$.trecho') AS trecho,
              json_extract(v.registro, '$.status_viagem') AS status_viagem,
              json_extract(v.registro, '$.modal') AS modal,
              json_extract(v.registro, '$.prazo_dias') AS prazo_dias,
              json_extract(v.registro, '$.inicio_em') AS inicio_em,
              json_extract(v.registro, '$.conclusao_em') AS conclusao_em,
              json_extract(v.registro, '$.fuso_horario') AS fuso_horario
       FROM viagem_compartilhamentos c JOIN viagens v ON v.id = c.viagem_id
       WHERE v.owner_id = ? AND c.token_hash = ? AND c.expires_at > ?`,
      owner,
      await digest(token),
      new Date().toISOString(),
    );
    return viagem
      ? reply({ ...viagem, trecho: JSON.parse(viagem.trecho ?? "[]") })
      : indisponivel();
  } catch {
    return reply({ erro: "Não foi possível consultar a viagem. Tente novamente." }, 500);
  }
}
