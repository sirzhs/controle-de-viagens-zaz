import { Plane, Ship, Truck } from "lucide-react";
import {
  andamento,
  type AndamentoViagem as Andamento,
  type ModalViagem,
} from "@/lib/acompanhamento";
import { fusoViagem, nomeFuso } from "@/lib/fusos";
import { formatDateBR } from "@/lib/viagens";
import { cn } from "@/lib/utils";

const iconesDoModal = { "Aéreo": Plane, "Aquaviário": Ship, "Rodoviário": Truck };
const coresDoModal = {
  "Aéreo": "bg-sky-100 text-sky-900",
  "Aquaviário": "bg-cyan-100 text-cyan-900",
  "Rodoviário": "bg-teal-100 text-teal-900",
};

const coresDoProgresso = {
  aguardando: { painel: "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100", trilho: "bg-amber-200 dark:bg-amber-900", preenchimento: "bg-amber-500", icone: "bg-amber-500 text-slate-950" },
  em_viagem: { painel: "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100", trilho: "bg-emerald-200 dark:bg-emerald-900", preenchimento: "bg-emerald-600", icone: "bg-emerald-700 text-white" },
  atrasada: { painel: "border-red-200 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950 dark:text-red-100", trilho: "bg-red-200 dark:bg-red-900", preenchimento: "bg-red-600", icone: "bg-red-700 text-white" },
  finalizada: { painel: "border-blue-200 bg-blue-50 text-blue-950 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-100", trilho: "bg-blue-200 dark:bg-blue-900", preenchimento: "bg-blue-600", icone: "bg-blue-700 text-white" },
};

export function ModalBadge({ modal }: { modal: ModalViagem }) {
  const Icon = iconesDoModal[modal];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", coresDoModal[modal])}>
      <Icon className="size-3.5" aria-hidden="true" />
      {modal}
    </span>
  );
}

export function AndamentoViagem({
  viagem,
  agora,
  compacto = false,
}: {
  viagem: Andamento & { modal?: ModalViagem | null };
  agora: Date;
  compacto?: boolean;
}) {
  const info = andamento(viagem, agora);
  const estado = viagem.status_viagem === "Aguardando" ? "aguardando"
    : info.situacao === "no_prazo" || info.situacao === "sem_prazo" ? "em_viagem"
    : info.situacao;
  const label = {
    finalizada: "Finalizada",
    atrasada: "Atrasada",
    em_viagem: viagem.status_viagem === "Trecho-fluvial" ? "Trecho-fluvial" : "Em viagem",
    aguardando: info.inicio ? "Aguardando" : "Aguardando início",
  }[estado];
  const cores = coresDoProgresso[estado];
  const progresso = info.finalizada ? 100 : !info.inicio ? 0
    : info.dias !== null && viagem.prazo_dias ? Math.min(100, Math.round(info.dias / viagem.prazo_dias * 100)) : null;
  const dia = info.dias !== null ? `Dia ${info.dias}${viagem.prazo_dias ? ` de ${viagem.prazo_dias}` : ""}` : null;
  const Icon = viagem.modal ? iconesDoModal[viagem.modal] : null;

  return (
    <div className={cn("space-y-2 rounded-xl border px-3 py-3 text-sm sm:px-4", cores.painel)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <strong>{label}</strong>
        {dia && <span className="font-semibold tabular-nums">{dia}</span>}
      </div>
      <div className="relative flex h-8 items-center" role="progressbar"
        aria-label={viagem.modal ? `Progresso no prazo · ${viagem.modal}` : "Progresso no prazo"}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={progresso ?? undefined}
        aria-valuetext={[label, dia, progresso === null ? "Prazo ainda não informado" : null].filter(Boolean).join(" · ")}>
        <div className={cn("h-2.5 w-full overflow-hidden rounded-full", cores.trilho)}>
          {progresso !== null && <div className={cn("h-full rounded-full transition-[width] motion-reduce:transition-none", cores.preenchimento)}
            style={{ width: `${progresso}%` }} />}
        </div>
        {Icon && <span aria-hidden="true" className={cn("absolute grid size-8 -translate-x-1/2 place-items-center rounded-full ring-2 ring-white dark:ring-card", cores.icone)}
          style={{ left: `clamp(1rem, ${progresso ?? 0}%, calc(100% - 1rem))` }}>
          <Icon className="size-4" />
        </span>}
      </div>
      {info.atraso > 0 ? (
        <p className={cn("font-medium", estado === "aguardando" && "text-red-800 dark:text-red-300")}>
          {info.atraso} {info.atraso === 1 ? "dia" : "dias"} de atraso
          {info.finalizada ? " na conclusão" : ""}
        </p>
      ) : estado === "atrasada" ? (
        <p className="font-medium">Atraso registrado no acompanhamento</p>
      ) : info.finalizada && info.previsao && viagem.conclusao_em ? (
        <p>Concluída dentro do prazo</p>
      ) : !info.finalizada && info.previsao ? (
        <p>{info.restante === 0 ? "Vence hoje" : `${info.restante} dias até o prazo`}</p>
      ) : info.inicio ? (
        <p>Prazo ainda não informado</p>
      ) : (
        <p>
          {viagem.prazo_dias
            ? `Duração prevista de ${viagem.prazo_dias} dias`
            : "Prazo ainda não informado"}
        </p>
      )}
      {info.previsao && (
        <p className="text-xs">Previsão de término {formatDateBR(info.previsao)}</p>
      )}
      <p className="text-xs">Fuso {nomeFuso(fusoViagem(viagem))}</p>
      {!compacto && (
        <div className="flex flex-wrap gap-x-5 text-xs">
          <span>Início {formatDateBR(viagem.inicio_em)}</span>
          {info.finalizada && <span>Conclusão {formatDateBR(viagem.conclusao_em)}</span>}
        </div>
      )}
    </div>
  );
}
