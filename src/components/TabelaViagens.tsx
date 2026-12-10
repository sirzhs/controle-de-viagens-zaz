import { useMemo, useState } from "react";
import { ArrowUpDown, ArrowUpRight } from "lucide-react";
import { ModalBadge } from "@/components/AndamentoViagem";
import { StatusBadge } from "@/components/StatusBadge";
import { andamento } from "@/lib/acompanhamento";
import { fusoViagem } from "@/lib/fusos";
import { formatDateBR, formatPlaca, STATUS_VIAGEM, temDoisDocumentos } from "@/lib/viagens";
import { COLUNAS_LISTA, type ColunaLista } from "@/lib/viagens-painel";
import type { Viagem } from "@/lib/viagens-api";

type Ordem = "data" | "mc" | "rota" | "motorista" | "status" | "prazo" | "atualizacao";
type Props = {
  viagens: Viagem[]; agora: Date; colunas: ColunaLista[]; ocupado: boolean; podeAtualizar: boolean;
  onOpen: (id: string) => void; onStatus: (viagem: Viagem, status: Viagem["status_viagem"]) => Promise<void>;
};

function valorOrdenacao(viagem: Viagem, campo: Ordem, agora: Date) {
  switch (campo) {
    case "mc": return viagem.mc;
    case "rota": return [viagem.via_uf, ...viagem.trecho].join(" → ");
    case "motorista": return viagem.motorista_nome;
    case "status": return viagem.status_viagem;
    case "prazo": return andamento(viagem, agora).previsao;
    case "atualizacao": return viagem.updated_at;
    default: return viagem.data;
  }
}

export function PrazoViagem({ viagem, agora }: { viagem: Viagem; agora: Date }) {
  const info = andamento(viagem, agora);
  return <div className="text-sm">
    <span className="block whitespace-nowrap font-medium">{info.previsao ? formatDateBR(info.previsao) : viagem.prazo_dias ? `${viagem.prazo_dias} dias após início` : "Sem prazo"}</span>
    <span className={`text-xs ${info.atraso || info.situacao === "atrasada" ? "text-destructive" : "text-muted-foreground"}`}>
      {info.atraso > 0 ? `${info.atraso} ${info.atraso === 1 ? "dia" : "dias"} de atraso` : info.finalizada ? "Concluída" : info.situacao === "atrasada" ? "Atraso informado" : info.previsao ? info.restante === 0 ? "Vence hoje" : `${info.restante} dias restantes` : "Prazo pendente"}
    </span>
  </div>;
}

export function AtualizacaoViagem({ viagem }: { viagem: Viagem }) {
  const data = new Date(viagem.updated_at);
  return <span className="whitespace-nowrap text-xs text-muted-foreground">{Number.isNaN(data.getTime()) ? "—" : new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: fusoViagem(viagem) }).format(data)}</span>;
}

export function TabelaViagens({ viagens, agora, colunas, ocupado, podeAtualizar, onOpen, onStatus }: Props) {
  const [ordem, setOrdem] = useState<{ campo: Ordem; asc: boolean }>({ campo: "data", asc: false });
  const ordenadas = useMemo(() => [...viagens].sort((a, b) => {
    const valorA = valorOrdenacao(a, ordem.campo, agora);
    const valorB = valorOrdenacao(b, ordem.campo, agora);
    if (!valorA) return valorB ? 1 : 0;
    if (!valorB) return -1;
    return valorA.localeCompare(valorB, "pt-BR", { numeric: true }) * (ordem.asc ? 1 : -1);
  }), [viagens, ordem, agora]);
  const opcionais = (Object.keys(COLUNAS_LISTA) as ColunaLista[]).filter((campo) => colunas.includes(campo));
  const cabecalho = (nome: string, campo: Ordem) => <th scope="col" aria-sort={ordem.campo === campo ? ordem.asc ? "ascending" : "descending" : "none"}>
    <button type="button" className="inline-flex items-center gap-1.5 py-2 text-left" aria-label={`Ordenar por ${nome}`} onClick={() => setOrdem({ campo, asc: ordem.campo === campo ? !ordem.asc : true })}>{nome}<ArrowUpDown className="size-3" aria-hidden="true" /></button>
  </th>;
  return <div className="console-table-scroll overflow-x-auto rounded-xl border bg-card">
    <table className="console-table w-full text-left text-sm">
      <caption className="sr-only">Viagens da operação. Abra o MC para ver os detalhes.</caption>
      <thead><tr>{cabecalho("MC", "mc")}{cabecalho("Saída", "data")}{cabecalho("Rota", "rota")}
        {opcionais.map((campo) => campo === "motorista" || campo === "prazo" || campo === "atualizacao"
          ? <SortHeader key={campo} nome={COLUNAS_LISTA[campo]} campo={campo} ordem={ordem} onSort={setOrdem} />
          : <th key={campo} scope="col">{COLUNAS_LISTA[campo]}</th>)}
        {cabecalho("Status", "status")}
      </tr></thead>
      <tbody>{ordenadas.map((viagem) => <tr key={viagem.id}>
        <td><button type="button" className="inline-flex max-w-52 items-center gap-1.5 text-left font-semibold text-primary hover:underline" onClick={() => onOpen(viagem.id)}>
          <span className="break-all">{temDoisDocumentos(viagem.mc) ? "2 MC" : "MC"} {viagem.mc}</span><ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
        </button></td>
        <td className="whitespace-nowrap">{formatDateBR(viagem.data)}</td>
        <td><span className="block min-w-28 max-w-52 font-medium">{[viagem.via_uf, ...viagem.trecho].join(" → ")}</span></td>
        {opcionais.map((campo) => <td key={campo}>
          {campo === "mdf" && <span className="block max-w-40 break-all font-mono text-xs">{viagem.mdf || "—"}</span>}
          {campo === "motorista" && <span className="block min-w-28 max-w-44">{viagem.motorista_nome || "—"}</span>}
          {campo === "placas" && <div className="whitespace-nowrap font-mono text-xs"><p>{formatPlaca(viagem.placa_cavalo)}</p><p className="text-muted-foreground">{formatPlaca(viagem.placa_carreta)}</p></div>}
          {campo === "base" && <span className="block max-w-48 break-words text-xs" title={viagem.base || undefined}>{viagem.base?.split(" - ").at(-1) || "—"}</span>}
          {campo === "modal" && <ModalBadge modal={viagem.modal} />}
          {campo === "prazo" && <PrazoViagem viagem={viagem} agora={agora} />}
          {campo === "atualizacao" && <AtualizacaoViagem viagem={viagem} />}
        </td>)}
        <td>{podeAtualizar && viagem.status_viagem !== "Finalizado" ? <select className="h-9 max-w-40 rounded-md border bg-card px-2 text-xs" aria-label={`Status da viagem MC ${viagem.mc}`} disabled={ocupado} value={viagem.status_viagem} onChange={(event) => void onStatus(viagem, event.target.value as Viagem["status_viagem"])}>
          {STATUS_VIAGEM.map((status) => <option key={status}>{status}</option>)}
        </select> : <StatusBadge value={viagem.status_viagem} />}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

function SortHeader({ nome, campo, ordem, onSort }: {
  nome: string; campo: Ordem; ordem: { campo: Ordem; asc: boolean };
  onSort: (ordem: { campo: Ordem; asc: boolean }) => void;
}) {
  return <th scope="col" aria-sort={ordem.campo === campo ? ordem.asc ? "ascending" : "descending" : "none"}>
    <button type="button" className="inline-flex items-center gap-1.5 py-2 text-left" aria-label={`Ordenar por ${nome}`} onClick={() => onSort({ campo, asc: ordem.campo === campo ? !ordem.asc : true })}>{nome}<ArrowUpDown className="size-3" aria-hidden="true" /></button>
  </th>;
}
