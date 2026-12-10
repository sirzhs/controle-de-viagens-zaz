import { z } from "zod";
import { correspondeAlerta } from "./viagens-painel.ts";
import { fusoViagem, hojeNoFuso } from "./fusos.ts";
import { temDoisDocumentos } from "./viagens.ts";
import type { Viagem } from "./viagens-api.ts";
export const REGRAS_AVISO = [
  "atrasada",
  "vence_hoje",
  "sem_prazo",
  "sem_atualizacao",
  "mdf",
  "ciot",
  "ocorrencias",
] as const;
export type RegraAviso = (typeof REGRAS_AVISO)[number];
export const marcadorAvisoSchema = z.object({
  usuario: z.string().min(1).max(100),
  regra: z.enum(REGRAS_AVISO),
  versao: z.string().max(100),
  tratado_em: z.string().datetime(),
});
export type MarcadorAviso = z.infer<typeof marcadorAvisoSchema>;
export type AvisoTratado = Omit<MarcadorAviso, "usuario">;
export function versaoAvisos(v: Viagem, agora: Date) {
  return v.updated_at + "|" + hojeNoFuso(fusoViagem(v), agora);
}
export function avisosViagem(v: Viagem, agora: Date) {
  const avisos: {
    regra: RegraAviso;
    titulo: string;
    prioridade: number;
    tratado: boolean;
    versao: string;
  }[] = [];
  const versao = versaoAvisos(v, agora);
  function adicionar(regra: RegraAviso, titulo: string, prioridade: number) {
    avisos.push({
      regra,
      titulo,
      prioridade,
      versao,
      tratado: (v.avisos_tratados ?? []).some((m) => m.regra === regra && m.versao === versao),
    });
  }
  if (correspondeAlerta(v, "atrasada", agora)) adicionar("atrasada", "Viagem atrasada", 3);
  if (correspondeAlerta(v, "vence_hoje", agora)) adicionar("vence_hoje", "Prazo vence hoje", 2);
  if (correspondeAlerta(v, "sem_prazo", agora)) adicionar("sem_prazo", "Prazo não definido", 1);
  if (correspondeAlerta(v, "sem_atualizacao", agora))
    adicionar("sem_atualizacao", "Sem atualização há 24h", 2);
  if (v.status_viagem !== "Finalizado") {
    if (!v.mdf?.trim() || temDoisDocumentos(v.mc) !== temDoisDocumentos(v.mdf))
      adicionar("mdf", "Conferir MC/MDF", 2);
    if (v.status_ciot === "Pendente") adicionar("ciot", "CIOT pendente", 1);
  }
  const abertas = v.ocorrencias ? v.ocorrencias.filter((o) => !o.resolvida_em) : null;
  const total = abertas ? abertas.length : (v.ocorrencias_abertas ?? 0);
  const prazo = abertas ? abertas.map((o) => o.prazo).sort()[0] : v.prazo_ocorrencia;
  if (total)
    adicionar(
      "ocorrencias",
      `${total} ocorrência(s) aguardando tratamento`,
      prazo && prazo < hojeNoFuso(fusoViagem(v), agora) ? 3 : 2,
    );
  return avisos;
}
export function avisosDaConta(v: Viagem, usuario: string): AvisoTratado[] {
  return (v.notificacoes ?? [])
    .filter((m) => m.usuario === usuario)
    .map(({ usuario: _, ...m }) => m);
}
