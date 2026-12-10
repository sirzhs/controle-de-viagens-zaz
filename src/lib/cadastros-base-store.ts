import type { ViagensDb } from "./viagens-store.ts";
import type { Permissao } from "./equipe.ts";
import {
  cadastroBaseSchema,
  chaveCadastro,
  type DadosCadastroBase,
  type CadastroBase,
} from "./cadastros-base.ts";
import { maskCpfForList } from "./viagens.ts";
import { readJson, isForeignRequest } from "./request-security.ts";
export const sqlCadastrosBase =
  "CREATE TABLE IF NOT EXISTS viagem_cadastros_base (id TEXT PRIMARY KEY,owner_id TEXT NOT NULL,tipo TEXT NOT NULL CHECK(tipo IN ('motorista','veiculo')),chave TEXT NOT NULL,registro TEXT NOT NULL CHECK(json_valid(registro)),created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(owner_id,tipo,chave))";
export async function prepararCadastrosBase(db: ViagensDb) {
  await db.run(sqlCadastrosBase);
}
export type CadastroBaseRow = {
  id: string;
  tipo: "motorista" | "veiculo";
  chave: string;
  registro: string;
  created_at: string;
  updated_at: string;
};
export function abrirCadastro(r: CadastroBaseRow): CadastroBase {
  return {
    id: r.id,
    tipo: r.tipo,
    dados: JSON.parse(r.registro),
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}
export async function cadastrosBaseApi(
  req: Request,
  db: ViagensDb,
  owner: string,
  admin: boolean,
  permissoes: Permissao[],
) {
  const reply = (b: unknown, status = 200) =>
    Response.json(b, { status, headers: { "Cache-Control": "no-store" } });
  const match = /^\/api\/cadastros-base(?:\/([a-f0-9-]{36}))?$/.exec(new URL(req.url).pathname);
  if (!match) return reply({ erro: "Endereço inválido." }, 404);
  if (
    !admin &&
    !(req.method === "POST" ? permissoes.includes("cadastrar") : permissoes.includes("visualizar"))
  )
    return reply({ erro: "Você não tem permissão para esta operação." }, 403);
  if (req.method !== "GET" && req.method !== "POST")
    return reply({ erro: "Método inválido." }, 405);
  if (req.method !== "GET" && isForeignRequest(req))
    return reply({ erro: "Origem inválida." }, 403);
  try {
    await prepararCadastrosBase(db);
    if (req.method === "GET") {
      const rows = match[1]
        ? await db.all<CadastroBaseRow>(
            "SELECT * FROM viagem_cadastros_base WHERE owner_id=? AND id=?",
            owner,
            match[1],
          )
        : await db.all<CadastroBaseRow>(
            "SELECT * FROM viagem_cadastros_base WHERE owner_id=? ORDER BY updated_at DESC",
            owner,
          );
      const records = rows.map((r) => {
        const c = abrirCadastro(r);
        if (c.dados.tipo === "motorista" && (!match[1] || !admin))
          c.dados.cpf = maskCpfForList(c.dados.cpf);
        return c;
      });
      return reply(match[1] ? (records[0] ?? null) : records);
    }
    if (match[1]) return reply({ erro: "Use o cadastro geral para salvar." }, 405);
    const body = await readJson(req, 4096);
    if (!body.ok) return reply({ erro: "Cadastro inválido ou muito grande." }, body.status);
    const c = cadastroBaseSchema.safeParse(body.data);
    if (!c.success) return reply({ erro: c.error.issues[0]?.message ?? "Revise o cadastro." }, 400);
    const chave = chaveCadastro(c.data),
      registro = JSON.stringify(c.data),
      now = new Date().toISOString();
    const [atual] = await db.all<CadastroBaseRow>(
      "SELECT * FROM viagem_cadastros_base WHERE owner_id=? AND tipo=? AND chave=?",
      owner,
      c.data.tipo,
      chave,
    );
    if (atual) {
      if (atual.registro !== registro) {
        if (!admin)
          return reply(
            {
              erro: "Cadastro já existe com dados diferentes. Solicite a correção à administração.",
            },
            409,
          );
        const n = await db.run(
          "UPDATE viagem_cadastros_base SET registro=?,updated_at=? WHERE owner_id=? AND id=? AND registro=?",
          registro,
          now,
          owner,
          atual.id,
          atual.registro,
        );
        if (!n)
          return reply({ erro: "Cadastro alterado por outra pessoa. Atualize a seleção." }, 409);
      }
      return reply({ id: atual.id });
    }
    const id = crypto.randomUUID();
    await db.run(
      "INSERT INTO viagem_cadastros_base(id,owner_id,tipo,chave,registro,created_at,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(owner_id,tipo,chave) DO NOTHING",
      id,
      owner,
      c.data.tipo,
      chave,
      registro,
      now,
      now,
    );
    const [salvo] = await db.all<CadastroBaseRow>(
      "SELECT * FROM viagem_cadastros_base WHERE owner_id=? AND tipo=? AND chave=?",
      owner,
      c.data.tipo,
      chave,
    );
    if (!salvo || salvo.registro !== registro)
      return reply({ erro: "Cadastro alterado por outra pessoa. Atualize a seleção." }, 409);
    return reply({ id: salvo.id }, 201);
  } catch {
    return reply({ erro: "Não foi possível acessar os cadastros." }, 500);
  }
}
export async function obterDadosCadastro(
  db: ViagensDb,
  owner: string,
  id: string,
  tipo: DadosCadastroBase["tipo"],
) {
  await prepararCadastrosBase(db);
  const [r] = await db.all<CadastroBaseRow>(
    "SELECT * FROM viagem_cadastros_base WHERE owner_id=? AND id=? AND tipo=?",
    owner,
    id,
    tipo,
  );
  if (!r) throw new Error("Cadastro selecionado não encontrado. Selecione novamente.");
  return cadastroBaseSchema.parse(JSON.parse(r.registro));
}
