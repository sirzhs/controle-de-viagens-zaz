import { hashPassword, strongPassword } from "./acesso.ts";
import { documentoValido, permissoesValidas, type Usuario } from "./equipe.ts";
import { isForeignRequest, readJson } from "./request-security.ts";
import type { ViagensDb } from "./viagens-store.ts";

const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

function cadastro(value: unknown, adminDocumento: string) {
  const input = value as { nome?: unknown; documento?: unknown } | null;
  const documento = documentoValido(input?.documento);
  const nome = typeof input?.nome === "string" ? input.nome.trim() : "";
  return documento && documento !== adminDocumento && nome && nome.length <= 120
    ? { nome, documento }
    : null;
}

export async function equipeApi(
  request: Request,
  db: ViagensDb,
  owner: string,
  admin: boolean,
  adminDocumento: string,
  pepper?: string,
) {
  if (!admin) return reply({ erro: "Somente o administrador pode gerenciar usuários." }, 403);
  const { pathname } = new URL(request.url);
  const method = request.method;

  if (method === "GET" && pathname === "/api/usuarios") {
    const rows = await db.all<
      Omit<Usuario, "ativo" | "permissoes" | "temSenha"> & {
        ativo: number;
        permissoes: string;
        temSenha: number;
      }
    >(
      `SELECT documento, nome, ativo, permissoes, senha_hash IS NOT NULL AS temSenha
      FROM viagem_usuarios WHERE owner_id = ? ORDER BY nome, documento`,
      owner,
    );
    return reply(
      rows.map((row) => ({
        ...row,
        ativo: row.ativo === 1,
        permissoes: JSON.parse(row.permissoes),
        temSenha: row.temSenha === 1,
      })),
    );
  }
  if (isForeignRequest(request)) return reply({ erro: "Origem da operação inválida." }, 403);
  if (
    !(pathname === "/api/usuarios" && ["POST", "PATCH"].includes(method)) &&
    !(pathname === "/api/usuarios/importar" && method === "POST")
  ) {
    return reply({ erro: "Operação indisponível." }, 405);
  }
  const importing = pathname === "/api/usuarios/importar";
  const payload = await readJson(request, importing ? 60_000 : 2048);
  if (!payload.ok)
    return reply(
      { erro: "Arquivo ou cadastro inválido ou acima do tamanho permitido." },
      payload.status,
    );

  if (importing) {
    if (!Array.isArray(payload.data) || payload.data.length < 1 || payload.data.length > 200) {
      return reply({ erro: "Envie de 1 a 200 usuários por importação." }, 400);
    }
    const unique = new Map<string, { nome: string; documento: string; versao: string }>();
    for (const row of payload.data) {
      const item = cadastro(row, adminDocumento);
      if (!item)
        return reply({ erro: "A lista contém um documento inválido, reservado ou sem nome." }, 400);
      if (!unique.has(item.documento))
        unique.set(item.documento, { ...item, versao: crypto.randomUUID() });
    }
    const added = await db.run(
      `INSERT INTO viagem_usuarios (owner_id, documento, nome, versao)
      SELECT ?, json_extract(value, '$.documento'), json_extract(value, '$.nome'), json_extract(value, '$.versao')
      FROM json_each(?) WHERE 1 ON CONFLICT(owner_id, documento) DO NOTHING`,
      owner,
      JSON.stringify([...unique.values()]),
    );
    return reply({ incluidos: added, ignorados: payload.data.length - added });
  }

  const item = cadastro(payload.data, adminDocumento);
  if (!item) return reply({ erro: "Informe um nome e um CPF ou CNPJ válido da equipe." }, 400);
  if (method === "POST") {
    const added = await db.run(
      `INSERT INTO viagem_usuarios (owner_id, documento, nome, versao)
      VALUES (?, ?, ?, ?) ON CONFLICT(owner_id, documento) DO NOTHING`,
      owner,
      item.documento,
      item.nome,
      crypto.randomUUID(),
    );
    return added
      ? reply({ salvo: true }, 201)
      : reply({ erro: "Este CPF ou CNPJ já foi cadastrado." }, 409);
  }

  const { ativo, permissoes, senha } = payload.data as {
    ativo: unknown;
    permissoes: unknown;
    senha?: unknown;
  };
  if (typeof ativo !== "boolean" || !permissoesValidas(permissoes)) {
    return reply({ erro: "Revise as permissões e a situação do usuário." }, 400);
  }
  if (senha !== undefined && !strongPassword(senha)) {
    return reply({ erro: "Use de 14 a 128 caracteres, com letras e números ou símbolos." }, 400);
  }
  if (ativo && !pepper)
    return reply({ erro: "A ativação da equipe ainda não foi configurada no servidor." }, 503);
  if (senha !== undefined && !pepper)
    return reply({ erro: "O servidor ainda não pode gravar senhas da equipe." }, 503);
  const senhaHash = senha !== undefined && pepper ? await hashPassword(senha, pepper) : "";
  const active = ativo ? "1" : "0";
  const changed = await db.run(
    `UPDATE viagem_usuarios SET nome = ?, permissoes = ?, ativo = CAST(? AS INTEGER),
      senha_hash = COALESCE(NULLIF(?, ''), senha_hash),
      versao = CASE WHEN ativo != CAST(? AS INTEGER) OR ? != '' THEN ? ELSE versao END
    WHERE owner_id = ? AND documento = ? AND (CAST(? AS INTEGER) = 0 OR senha_hash IS NOT NULL OR ? != '')`,
    item.nome,
    JSON.stringify(permissoes),
    active,
    senhaHash,
    active,
    senhaHash,
    crypto.randomUUID(),
    owner,
    item.documento,
    active,
    senhaHash,
  );
  if (changed) return reply({ salvo: true });
  const [exists] = await db.all(
    "SELECT 1 FROM viagem_usuarios WHERE owner_id = ? AND documento = ?",
    owner,
    item.documento,
  );
  return exists
    ? reply({ erro: "Defina uma senha antes de ativar o acesso." }, 400)
    : reply({ erro: "Usuário não encontrado." }, 404);
}
