import { z } from "zod";
import { fusoViagem, hojeNoFuso } from "./fusos.ts";
import { STATUS_VIAGEM } from "./viagens.ts";
import { dataValida, type EventoViagem, type AndamentoViagem } from "./acompanhamento.ts";

export const atualizacaoSchema = z.object({
  acao: z.enum(["iniciar", "atualizar", "prazo", "reabrir", "corrigir_inicio"]).optional(),
  status_viagem: z.enum(STATUS_VIAGEM).optional(),
  prazo_dias: z.number().int().min(1).max(730).optional(),
  data_inicio: z.string().refine(dataValida, "Informe uma data de início válida").optional(),
  observacao: z.string().trim().max(500).optional(),
  operacao_id: z.string().uuid().optional(),
});

type Atualizacao = z.output<typeof atualizacaoSchema>;
export type RegistroAcompanhado = AndamentoViagem & Record<string, unknown>;

export function aplicarAcompanhamento(
  registro: RegistroAcompanhado,
  input: Atualizacao,
  admin: boolean,
  now = new Date(),
  dataSaidaNoCadastro?: string,
) {
  const fuso = fusoViagem(registro);
  const hoje = hojeNoFuso(fuso, now);
  const acao = input.acao ?? "atualizar";
  const id = input.operacao_id ?? crypto.randomUUID();
  if (["prazo", "reabrir"].includes(acao) && !admin)
    throw new Error("Somente a administração pode alterar o prazo ou reabrir uma viagem.");
  if (acao === "corrigir_inicio" && !admin)
    throw new Error("Somente a administração pode corrigir a data de início.");
  if (input.data_inicio !== undefined && (!admin || (acao !== "iniciar" && acao !== "corrigir_inicio"))) {
    throw new Error(
      "A data de início só pode ser informada pela administração ao iniciar a viagem.",
    );
  }
  if (input.prazo_dias !== undefined && acao !== "prazo")
    throw new Error("Use o ajuste de prazo para alterar a duração.");
  const events = registro.acompanhamento ?? [];
  if (events.some((event) => event.id === id)) return registro;
  let status = input.status_viagem ?? registro.status_viagem;
  let inicio = registro.inicio_em ?? null;
  let conclusao = registro.conclusao_em ?? null;
  let prazo = registro.prazo_dias ?? null;
  let tipo: EventoViagem["tipo"] = input.observacao ? "observacao" : "status";
  let dia = hoje;
  let correcao: Pick<EventoViagem, "inicio_anterior" | "inicio_corrigido"> | undefined;

  if (acao === "prazo") {
    if (input.prazo_dias === undefined) throw new Error("Informe o prazo em dias.");
    if (input.status_viagem !== undefined)
      throw new Error("Altere o status em uma atualização separada.");
    prazo = input.prazo_dias;
    tipo = "prazo";
  } else if (acao === "iniciar") {
    if (registro.status_viagem === "Finalizado")
      throw new Error("Reabra a viagem antes de iniciar.");
    if (inicio) throw new Error("Esta viagem já foi iniciada.");
    if (!prazo) throw new Error("A administração precisa definir o prazo antes de iniciar.");
    inicio = input.data_inicio ?? hoje;
    if (inicio > hoje) throw new Error("O início da viagem não pode estar no futuro.");
    status = "Em viagem";
    conclusao = null;
    dia = inicio;
    tipo = "inicio";
  } else if (acao === "corrigir_inicio") {
    if (!inicio) throw new Error("A viagem ainda não tem uma data de início.");
    if (!input.data_inicio || !input.observacao)
      throw new Error("Informe a data real da saída e o motivo da correção.");
    if (input.status_viagem !== undefined) throw new Error("Altere o status em uma atualização separada.");
    if (input.data_inicio > hoje || (conclusao && input.data_inicio > conclusao))
      throw new Error("O início não pode ser posterior a hoje nem à conclusão.");
    if (input.data_inicio === inicio) throw new Error("Informe uma data diferente do início atual.");
    correcao = { inicio_anterior: inicio, inicio_corrigido: input.data_inicio };
    inicio = input.data_inicio;
    tipo = "correcao_inicio";
  } else if (acao === "reabrir") {
    if (registro.status_viagem !== "Finalizado") throw new Error("Esta viagem já está aberta.");
    if (!input.observacao) throw new Error("Informe o motivo da reabertura.");
    if (status === "Finalizado") status = inicio ? "Em viagem" : "Aguardando";
    conclusao = null;
    tipo = "reabertura";
  } else {
    if (registro.status_viagem === "Finalizado") {
      if (status !== "Finalizado")
        throw new Error("Use a reabertura para retomar uma viagem finalizada.");
      if (!input.observacao) return registro;
    }
    if (!inicio && ["Em viagem", "Trecho-fluvial"].includes(status)) {
      inicio = dataSaidaNoCadastro ?? hoje;
      if (!dataValida(inicio) || inicio > hoje)
        throw new Error("Informe uma data de saída válida, igual ou anterior a hoje.");
      dia = inicio;
      tipo = "inicio";
    }
    if (status === "Finalizado" && registro.status_viagem !== "Finalizado") conclusao = hoje;
    if (!input.observacao && status === registro.status_viagem) return registro;
  }

  const event: EventoViagem = {
    id,
    dia,
    registrado_em: now.toISOString(),
    status: status as EventoViagem["status"],
    tipo,
    observacao: input.observacao ?? "",
    prazo_dias: prazo,
    ...correcao,
  };
  return {
    ...registro,
    fuso_horario: fuso,
    status_viagem: status,
    prazo_dias: prazo,
    inicio_em: inicio,
    conclusao_em: conclusao,
    acompanhamento: [...events, event],
  };
}
