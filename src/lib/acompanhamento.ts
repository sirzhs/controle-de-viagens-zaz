import { STATUS_VIAGEM, type MODAIS } from "./viagens.ts";
import { fusoViagem, hojeNoFuso } from "./fusos.ts";

export type EventoViagem = {
  id: string;
  dia: string;
  registrado_em: string;
  status: (typeof STATUS_VIAGEM)[number];
  tipo: "inicio" | "status" | "observacao" | "prazo" | "reabertura" | "correcao_inicio";
  inicio_anterior?: string;
  inicio_corrigido?: string;
  observacao: string;
  prazo_dias: number | null;
};

export type AndamentoViagem = {
  status_viagem: string;
  fuso_horario?: string | null;
  via_uf?: string;
  prazo_dias?: number | null;
  inicio_em?: string | null;
  conclusao_em?: string | null;
  acompanhamento?: EventoViagem[];
};
export type ModalViagem = (typeof MODAIS)[number];
export const diaMs = 86_400_000;

export function dataValida(data: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(data) &&
    !Number.isNaN(Date.parse(data)) &&
    new Date(data + "T00:00:00Z").toISOString().slice(0, 10) === data
  );
}

export function somarDias(data: string, dias: number) {
  return new Date(Date.parse(data + "T00:00:00Z") + dias * diaMs).toISOString().slice(0, 10);
}

export function diferencaDias(inicio: string, fim: string) {
  return Math.round((Date.parse(fim + "T00:00:00Z") - Date.parse(inicio + "T00:00:00Z")) / diaMs);
}

export function andamento(viagem: AndamentoViagem, now: Date | string = new Date()) {
  const hoje = typeof now === "string" ? now : hojeNoFuso(fusoViagem(viagem), now);
  const finalizada = viagem.status_viagem === "Finalizado";
  const inicio = viagem.inicio_em;
  const prazo = viagem.prazo_dias;
  const fim = finalizada ? viagem.conclusao_em : hoje;
  const dias = inicio && fim ? Math.max(1, diferencaDias(inicio, fim) + 1) : null;
  const previsao = inicio && prazo ? somarDias(inicio, prazo - 1) : null;
  const atraso = previsao && fim ? Math.max(0, diferencaDias(previsao, fim)) : 0;
  const restante = previsao && fim ? Math.max(0, diferencaDias(fim, previsao)) : null;
  const situacao: "finalizada" | "atrasada" | "aguardando" | "sem_prazo" | "no_prazo" = finalizada
    ? "finalizada"
    : viagem.status_viagem === "Atrasada" || atraso > 0
      ? "atrasada"
      : !inicio
        ? "aguardando"
        : !prazo
          ? "sem_prazo"
          : "no_prazo";
  return { finalizada, inicio, dias, previsao, atraso, restante, situacao };
}

export function diaDaViagem(viagem: AndamentoViagem, dia: string) {
  const events = (viagem.acompanhamento ?? []).filter((event) => event.tipo !== "correcao_inicio" && event.dia <= dia);
  return events.at(-1)?.status ?? "Sem registro";
}
