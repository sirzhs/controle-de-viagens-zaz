import { fusoViagem, hojeNoFuso } from "./fusos";
import { comparativoViagem } from "./operacao";
import { correspondeAlerta } from "./viagens-painel";
import { temDoisDocumentos } from "./viagens";
import type { Viagem } from "./viagens-api";

export function pendenciasViagem(v: Viagem, agora: Date) {
  const ocorrenciasAbertas = (v.ocorrencias ?? []).filter(o => !o.resolvida_em);
  const quantidadeOcorrencias = v.ocorrencias ? ocorrenciasAbertas.length : v.ocorrencias_abertas ?? 0;
  const menorPrazo = v.ocorrencias ? ocorrenciasAbertas.map(o=>o.prazo).sort()[0] : v.prazo_ocorrencia;
  const ocorrencias = quantidadeOcorrencias ? [{ motivo: `${quantidadeOcorrencias} ocorrência(s) aberta(s)`, prioridade: menorPrazo && menorPrazo < hojeNoFuso(fusoViagem(v), agora) ? 3 : 2 }] : [];
  if (v.status_viagem === "Finalizado") return ocorrencias;
  const itens: { motivo: string; prioridade: number }[] = [...ocorrencias];
  if (correspondeAlerta(v, "atrasada", agora)) itens.push({ motivo: "Viagem atrasada", prioridade: 3 });
  if (correspondeAlerta(v, "vence_hoje", agora)) itens.push({ motivo: "Prazo vence hoje", prioridade: 2 });
  if (!v.mdf?.trim()) itens.push({ motivo: "MDF não informado", prioridade: 1 });
  else if (temDoisDocumentos(v.mc) !== temDoisDocumentos(v.mdf)) itens.push({ motivo: "Conferir quantidade de MC/MDF", prioridade: 2 });
  if (v.status_ciot === "Pendente") itens.push({ motivo: "CIOT pendente", prioridade: 1 });
  if (!v.prazo_dias) itens.push({ motivo: "Prazo não definido", prioridade: 1 });
  if (correspondeAlerta(v, "sem_atualizacao", agora)) itens.push({ motivo: "Sem atualização há 24h", prioridade: 2 });
  return itens;
}

export function resumoOperacao(viagens: Viagem[], agora: Date) {
  const pendencias = viagens.map(v => ({ viagem: v, itens: pendenciasViagem(v, agora) }))
    .filter(p => p.itens.length).sort((a, b) => Math.max(...b.itens.map(i => i.prioridade)) - Math.max(...a.itens.map(i => i.prioridade)) || a.viagem.updated_at.localeCompare(b.viagem.updated_at));
  const bases = new Map<string, { nome: string; total: number; ativas: number; atrasadas: number; pendentes: number }>();
  for (const v of viagens) {
    const nome = v.base || "Base não informada";
    const b = bases.get(nome) ?? { nome, total: 0, ativas: 0, atrasadas: 0, pendentes: 0 };
    b.total++;
    if (v.status_viagem !== "Finalizado") b.ativas++;
    if (correspondeAlerta(v, "atrasada", agora)) b.atrasadas++;
    if (pendenciasViagem(v, agora).length) b.pendentes++;
    bases.set(nome, b);
  }
  const concluidas = viagens.filter(v => v.status_viagem === "Finalizado");
  const avaliadas = concluidas.filter(v => comparativoViagem(v).desvioFim !== null);
  const noPrazo = avaliadas.filter(v => comparativoViagem(v).desvioFim! <= 0).length;
  return { pendencias, bases: [...bases.values()].sort((a,b) => b.atrasadas-a.atrasadas || b.ativas-a.ativas || a.nome.localeCompare(b.nome)), concluidas: concluidas.length, avaliadas: avaliadas.length, noPrazo };
}
