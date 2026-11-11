import { documentoValido, type Permissao, type Usuario } from "./equipe";

export type CadastroUsuario = { nome: string; documento: string };
export type AtualizarUsuario = CadastroUsuario & {
  ativo: boolean;
  permissoes: Permissao[];
  senha?: string;
};

async function request<T>(path = "", method = "GET", body?: unknown): Promise<T> {
  const response = await fetch("/api/usuarios" + path, {
    method,
    cache: "no-store",
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.erro ?? "Não foi possível gerenciar usuários.");
  return result as T;
}

export const listarUsuarios = () => request<Usuario[]>();
export const cadastrarUsuario = (data: CadastroUsuario) => request("", "POST", data);
export const atualizarUsuario = (data: AtualizarUsuario) => request("", "PATCH", data);
export const importarUsuarios = (rows: CadastroUsuario[]) =>
  request<{ incluidos: number; ignorados: number }>("/importar", "POST", rows);

function splitCsv(line: string, delimiter: string) {
  const cells = [];
  let cursor = 0;
  for (;;) {
    const remaining = line.slice(cursor);
    const quoted = remaining.startsWith('"');
    const nextDelimiter = remaining.indexOf(delimiter);
    const unquoted = nextDelimiter < 0 ? remaining : remaining.slice(0, nextDelimiter);
    const match = quoted
      ? /^"((?:[^"]|"")*)"[ \t]*/.exec(remaining)
      : unquoted.includes('"')
        ? null
        : [unquoted];
    if (!match) return null;
    const matched = match[0]!;
    cells.push((quoted ? match[1]!.replace(/""/g, '"') : matched).trim());
    cursor += matched.length;
    if (cursor === line.length) return cells;
    if (line[cursor] !== delimiter) return null;
    cursor++;
  }
}

export function analisarCsv(raw: string, existentes: Usuario[]) {
  const lines = raw.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
  const header = lines.shift() ?? "";
  const delimiter = header.includes(";") ? ";" : ",";
  const fields = splitCsv(header, delimiter)?.map((field) => field.toLowerCase());
  const nameIndex = fields?.indexOf("nome") ?? -1;
  const docIndex = fields?.findIndex((field) => ["documento", "cpf", "cnpj"].includes(field)) ?? -1;
  if (fields?.length !== 2 || nameIndex < 0 || docIndex < 0) {
    throw new Error("A primeira linha deve ter as colunas nome e documento (CPF ou CNPJ).");
  }
  const seen = new Set(existentes.map((user) => user.documento));
  const rows: CadastroUsuario[] = [];
  const invalidas: number[] = [];
  let ignorados = 0;
  if (lines.filter((line) => line.trim()).length > 200)
    throw new Error("Use até 200 linhas por arquivo.");

  lines.forEach((line, index) => {
    if (!line.trim()) return;
    const cols = splitCsv(line.trim(), delimiter);
    const nome = cols?.[nameIndex];
    const documento = documentoValido(cols?.[docIndex]);
    if (cols?.length !== 2 || !nome || nome.length > 120 || !documento) invalidas.push(index + 2);
    else if (seen.has(documento)) ignorados++;
    else {
      rows.push({ nome, documento });
      seen.add(documento);
    }
  });
  return { rows, invalidas, ignorados };
}
