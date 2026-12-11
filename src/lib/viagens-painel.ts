import { andamento } from "./acompanhamento";
import type { Viagem } from "./viagens-api";

export const filtrosIniciais = {
  q: "", de: "", ate: "", modal: "", status: "", origem: "", base: "", situacao: "",
  fase: "todas", alerta: "",
};
export type FiltrosViagens = typeof filtrosIniciais;
export type AlertaViagem = "atrasada" | "vence_hoje" | "sem_prazo" | "sem_atualizacao";
export type VisaoSalva = { nome: string; filtros: FiltrosViagens };

export const COLUNAS_LISTA = {
  mdf: "MDF", motorista: "Motorista", placas: "Placas", base: "Base",
  modal: "Modal", prazo: "Prazo", atualizacao: "Última atualização",
};
export type ColunaLista = keyof typeof COLUNAS_LISTA;
export type PreferenciasPainel = { modo: "lista" | "quadro"; colunas: ColunaLista[] };
const preferenciasPadrao: PreferenciasPainel = {
  modo: "lista", colunas: ["mdf", "motorista", "placas", "prazo"],
};
const chavePreferencias = "zaz-painel-viagens-v1";
const chaveVisoes = "zaz-visoes-viagens-v1";

export function correspondeAlerta(viagem: Viagem, alerta: string, agora: Date): boolean {
  const info = andamento(viagem, agora);
  if (info.finalizada) return false;
  switch (alerta) {
    case "atrasada": return info.situacao === "atrasada";
    case "vence_hoje": return !!info.previsao && info.restante === 0 && info.atraso === 0;
    case "sem_prazo": return !viagem.prazo_dias;
    case "sem_atualizacao":
      return viagem.status_viagem !== "Aguardando" && agora.getTime() - Date.parse(viagem.updated_at) >= 86_400_000;
    default: return false;
  }
}

const normalizarBusca = (valor: string) => valor.normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[-\s]/g, "");

export function filtrarViagens(viagens: Viagem[], filtros: FiltrosViagens, agora: Date): Viagem[] {
  const busca = normalizarBusca(filtros.q);
  return viagens.filter((viagem) => {
    if (busca && ![viagem.mc, viagem.mdf, viagem.awb, viagem.motorista_nome, viagem.placa_cavalo, viagem.placa_carreta]
      .some((valor) => valor && normalizarBusca(valor).includes(busca))) return false;
    if (filtros.de && viagem.data < filtros.de) return false;
    if (filtros.ate && viagem.data > filtros.ate) return false;
    if (filtros.modal && viagem.modal !== filtros.modal) return false;
    if (filtros.status && viagem.status_viagem !== filtros.status) return false;
    if (filtros.origem && viagem.via_uf !== filtros.origem) return false;
    if (filtros.base && viagem.base !== filtros.base) return false;
    if (filtros.situacao && andamento(viagem, agora).situacao !== filtros.situacao) return false;
    if (filtros.alerta && !correspondeAlerta(viagem, filtros.alerta, agora)) return false;
    if (filtros.fase === "planejadas" && viagem.status_viagem !== "Aguardando") return false;
    if (filtros.fase === "andamento" && ["Aguardando", "Finalizado"].includes(viagem.status_viagem)) return false;
    if (filtros.fase === "concluidas" && viagem.status_viagem !== "Finalizado") return false;
    return true;
  });
}

export function lerPreferenciasPainel(): PreferenciasPainel {
  try {
    const valor = JSON.parse(localStorage.getItem(chavePreferencias) ?? "null");
    if (valor && ["lista", "quadro"].includes(valor.modo) && Array.isArray(valor.colunas)) {
      return {
        modo: valor.modo,
        colunas: [...new Set<ColunaLista>(valor.colunas.filter((coluna: unknown) =>
          typeof coluna === "string" && Object.hasOwn(COLUNAS_LISTA, coluna)))],
      };
    }
  } catch { /* As preferências são opcionais quando o navegador bloqueia armazenamento. */ }
  return { ...preferenciasPadrao, colunas: [...preferenciasPadrao.colunas] };
}

export function salvarPreferenciasPainel(preferencias: PreferenciasPainel) {
  try { localStorage.setItem(chavePreferencias, JSON.stringify(preferencias)); }
  catch { /* A visualização continua disponível durante esta sessão. */ }
}

export function lerVisoesSalvas(): VisaoSalva[] {
  try {
    const raw = localStorage.getItem(chaveVisoes);
    if (!raw || raw.length > 30_000) return [];
    const valores = JSON.parse(raw);
    if (!Array.isArray(valores)) return [];
    const visoes: VisaoSalva[] = [];
    for (const valor of valores.slice(0, 10)) {
      if (typeof valor?.nome !== "string" || !valor.nome.trim() || valor.nome.length > 60 ||
        !valor.filtros || typeof valor.filtros !== "object") continue;
      const filtros = { ...filtrosIniciais };
      for (const chave of Object.keys(filtros) as (keyof FiltrosViagens)[]) {
        if (chave !== "q" && typeof valor.filtros[chave] === "string" && valor.filtros[chave].length <= 200) {
          filtros[chave] = valor.filtros[chave];
        }
      }
      visoes.push({ nome: valor.nome.trim(), filtros });
    }
    return visoes;
  } catch { return []; }
}

export function salvarVisoesSalvas(visoes: VisaoSalva[]): boolean {
  try {
    // A busca livre pode conter documentos pessoais e permanece somente na memória.
    localStorage.setItem(chaveVisoes, JSON.stringify(visoes.map((visao) => ({
      ...visao, filtros: { ...visao.filtros, q: "" },
    }))));
    return true;
  } catch { return false; }
}
