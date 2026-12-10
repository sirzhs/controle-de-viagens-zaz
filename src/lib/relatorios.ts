import { comparativoViagem } from "./operacao";
import { pendenciasViagem } from "./torre-controle";
import type { Viagem } from "./viagens-api";
export function relatorioBases(viagens: Viagem[], agora: Date) {
  const grupos = new Map<
    string,
    {
      base: string;
      total: number;
      concluidas: number;
      avaliadas: number;
      noPrazo: number;
      pendencias: number;
      atrasoDias: number;
    }
  >();
  for (const v of viagens) {
    const base = v.base || "Base não informada";
    const b = grupos.get(base) ?? {
      base,
      total: 0,
      concluidas: 0,
      avaliadas: 0,
      noPrazo: 0,
      pendencias: 0,
      atrasoDias: 0,
    };
    b.total++;
    if (pendenciasViagem(v, agora).length) b.pendencias++;
    if (v.status_viagem === "Finalizado") {
      b.concluidas++;
      const c = comparativoViagem(v);
      if (c.desvioFim !== null) {
        b.avaliadas++;
        if (c.desvioFim <= 0) b.noPrazo++;
        else b.atrasoDias += c.desvioFim;
      }
    }
    grupos.set(base, b);
  }
  return [...grupos.values()].sort((a, b) => b.total - a.total || a.base.localeCompare(b.base));
}
export function baixarCsv(nome: string, linhas: (string | number)[][]) {
  const cell = (v: string | number) => {
    let s = String(v);
    if (/^[\s]*[=+@-]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const blob = new Blob(["\uFEFF" + linhas.map((l) => l.map(cell).join(";")).join("\r\n")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}
