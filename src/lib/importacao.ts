import {
  emptyViagem,
  viagemSchema,
  validarDocumentosDuplos,
  normalizePlaca,
  type ViagemForm,
} from "./viagens.ts";
export const colunasImportacao = [
  "data",
  "mc",
  "mdf",
  "tipo_mc",
  "modal",
  "via_uf",
  "trecho",
  "base",
  "motorista_nome",
  "motorista_cpf",
  "placa_cavalo",
  "placa_carreta",
  "motorista_tipo",
  "contrato",
  "ciot",
  "status_ciot",
] as const;
export const chaveMc = (v: string) => v.trim().replace(/\s/g, "").toUpperCase();
export function lerCsv(texto: string): string[][] {
  if (texto.length > 1_000_000) throw new Error("Use um CSV de até 1 MB.");
  const text = texto.replace(/^\uFEFF/, "");
  const primeiro = text.split(/\r?\n/)[0] ?? "";
  const sep = (primeiro.match(/;/g)?.length ?? 0) > (primeiro.match(/,/g)?.length ?? 0) ? ";" : ",";
  const linhas: string[][] = [];
  let linha: string[] = [];
  let campo = "";
  let aspas = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (aspas && text[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (aspas) {
        aspas = false;
        if (text[i + 1] && ![sep, "\r", "\n"].includes(text[i + 1]!))
          throw new Error("CSV inválido após aspas.");
      } else {
        if (campo) throw new Error("Aspas inválidas no CSV.");
        aspas = true;
      }
    } else if (!aspas && c === sep) {
      linha.push(campo);
      campo = "";
    } else if (!aspas && (c === "\n" || c === "\r")) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      linha.push(campo);
      if (linha.some((x) => x.trim())) linhas.push(linha);
      linha = [];
      campo = "";
    } else campo += c;
  }
  if (aspas) throw new Error("CSV com aspas não fechadas.");
  linha.push(campo);
  if (linha.some((x) => x.trim())) linhas.push(linha);
  if (linhas.length > 201) throw new Error("Importe até 200 viagens por arquivo.");
  return linhas;
}
export type LinhaImportacao = { linha: number; form: ViagemForm; erros: string[] };
export function prepararImportacao(
  linhas: string[][],
  existentes: { mc: string }[],
): LinhaImportacao[] {
  const cab = linhas[0]?.map((c) => c.trim().toLowerCase()) ?? [];
  if (!["data", "mc", "via_uf"].every((c) => cab.includes(c)))
    throw new Error("Cabeçalho obrigatório: data, mc e via_uf. Baixe o modelo CSV.");
  if (new Set(cab).size !== cab.length || cab.some((c) => !colunasImportacao.includes(c as never)))
    throw new Error("Cabeçalhos duplicados ou desconhecidos. Use o modelo CSV.");
  const vistos = new Set(existentes.map((v) => chaveMc(v.mc)));
  return linhas.slice(1).map((valores, i) => {
    const raw = Object.fromEntries(cab.map((c, j) => [c, valores[j]?.trim() ?? ""]));
    const form: ViagemForm = { ...emptyViagem() };
    for (const c of cab) if (c !== "trecho") (form as Record<string, unknown>)[c] = raw[c];
    form.trecho = (raw["trecho"] ?? "")
      .split(/[>|/]/)
      .map((x) => x.trim().toUpperCase())
      .filter(Boolean) as ViagemForm["trecho"];
    form.via_uf = form.via_uf.toUpperCase() as ViagemForm["via_uf"];
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(form.data))
      form.data = form.data.split("/").reverse().join("-");
    for (const k of ["placa_cavalo", "placa_carreta"] as const)
      if (form[k]) form[k] = normalizePlaca(form[k]!) ?? form[k];
    const checked = viagemSchema.safeParse(form);
    const erros = checked.success
      ? []
      : checked.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(form.data) ||
      Number.isNaN(Date.parse(form.data)) ||
      new Date(form.data + "T00:00:00Z").toISOString().slice(0, 10) !== form.data
    )
      erros.push("Data inválida");
    if (valores.length !== cab.length) erros.push("Quantidade de células diferente do cabeçalho");
    const duplos = validarDocumentosDuplos(form);
    if (duplos) erros.push(duplos.mensagem);
    const chave = chaveMc(form.mc);
    if (vistos.has(chave)) erros.push("MC duplicado no arquivo ou já cadastrado");
    vistos.add(chave);
    return { linha: i + 2, form, erros };
  });
}
