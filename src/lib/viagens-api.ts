import type { CadastrosReutilizaveis } from "./cadastros";
import type { Compartilhamento, ViagemCompartilhada } from "./compartilhamentos";
import { emptyViagem, formatCpf, type UF, type ViagemForm } from "./viagens";
import type { Viagem, ViagemRow } from "./viagens-store";

export type { Viagem } from "./viagens-store";

async function request<T>(path = "", method = "GET", body?: unknown): Promise<T> {
  const options: RequestInit = { method, cache: "no-store" };
  if (body !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }
  const response = await fetch(`/api/viagens${path}`, options);
  if (response.status === 204) return undefined as T;
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.erro ?? "Não foi possível acessar o banco de viagens.");
  return result as T;
}

export function getCadastros() {
  return request<CadastrosReutilizaveis>("/cadastros");
}

export function listViagens() {
  return request<Viagem[]>();
}

export function getViagem(id: string) {
  return request<Viagem | null>(`/${encodeURIComponent(id)}`);
}

export function createViagem(form: ViagemForm) {
  return request<{ id: string }>("", "POST", form);
}

export function updateViagem(id: string, form: ViagemForm | Pick<ViagemRow, "status_viagem">, versao?: string) {
  return request<{ id: string }>(`/${encodeURIComponent(id)}`, "mc" in form ? "PUT" : "PATCH", versao ? { ...form, versao } : form);
}

export function deleteViagem(id: string) {
  return request<void>(`/${encodeURIComponent(id)}`, "DELETE");
}

export function viagemToForm(r: Viagem): ViagemForm {
  const e = emptyViagem();
  return {
    ...e,
    motorista_cadastro_id: r.motorista_cadastro_id ?? null,
    veiculo_cadastro_id: r.veiculo_cadastro_id ?? null,
    ...(r.planejamento ? { planejamento: r.planejamento } : {}),
    ...(r.etapas ? { etapas: r.etapas } : {}),
    ...(r.documentos ? { documentos: r.documentos } : {}),
    data: r.data,
    tipo_mc: r.tipo_mc as ViagemForm["tipo_mc"],
    mc: r.mc,
    mdf: r.mdf ?? "",
    awb: r.awb ?? "",
    placa_cavalo: r.placa_cavalo ?? "",
    placa_carreta: r.placa_carreta ?? "",
    motorista_nome: r.motorista_nome ?? "",
    motorista_cpf: r.motorista_cpf && !r.motorista_cpf.includes("*") ? formatCpf(r.motorista_cpf) : (r.motorista_cpf ?? ""),
    motorista_tipo: (r.motorista_tipo ?? "") as ViagemForm["motorista_tipo"],
    contrato: r.contrato ?? "",
    ciot: r.ciot ?? "",
    status_ciot: r.status_ciot as ViagemForm["status_ciot"],
    modal: r.modal as ViagemForm["modal"],
    via_uf: r.via_uf as UF,
    trecho: r.trecho as UF[],
    status_viagem: r.status_viagem as ViagemForm["status_viagem"],
    prazo_dias: r.prazo_dias ?? null,
    fuso_horario: r.fuso_horario as ViagemForm["fuso_horario"] ?? "",
    balsa_empurrador: r.balsa_empurrador ?? "",
    capitao_nome: r.capitao_nome ?? "",
    porto: r.porto ?? "",
    base: r.base ?? "",
  };
}

export function getCompartilhamento(id: string) {
  return request<Compartilhamento | null>(`/${encodeURIComponent(id)}/compartilhamento`);
}

export function criarCompartilhamento(id: string) {
  return request<Compartilhamento & { token: string }>(`/${encodeURIComponent(id)}/compartilhamento`, "POST");
}

export function revogarCompartilhamento(id: string) {
  return request<void>(`/${encodeURIComponent(id)}/compartilhamento`, "DELETE");
}

export async function getViagemCompartilhada(token: string, signal: AbortSignal): Promise<ViagemCompartilhada | null> {
  const response = await fetch("/api/compartilhamento", {
    cache: "no-store",
    credentials: "omit",
    headers: { "X-Viagem-Token": token },
    signal,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Não foi possível consultar a viagem.");
  return response.json();
}

export type AtualizacaoAndamento = {
  acao: "iniciar" | "atualizar" | "prazo" | "reabrir" | "corrigir_inicio";
  observacao?: string;
  status_viagem?: ViagemForm["status_viagem"];
  prazo_dias?: number;
  data_inicio?: string;
  operacao_id: string;
};

export function atualizarAndamento(id: string, atualizacao: AtualizacaoAndamento) {
  return request<{ id: string }>(`/${encodeURIComponent(id)}`, "PATCH", atualizacao);
}
