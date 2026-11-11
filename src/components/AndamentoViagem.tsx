import { Plane, Ship, Truck } from "lucide-react";
import {
  andamento,
  type AndamentoViagem as Andamento,
  type ModalViagem,
} from "@/lib/acompanhamento";
import { fusoViagem, nomeFuso } from "@/lib/fusos";
import { formatDateBR } from "@/lib/viagens";
import { cn } from "@/lib/utils";

export function ModalBadge({ modal }: { modal: ModalViagem }) {
  const Icon = modal === "Aéreo" ? Plane : modal === "Aquaviário" ? Ship : Truck;
  return (
    <span className="inline-flex items-center gap-1 rounded border bg-background px-2 py-1 text-xs font-medium">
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
  viagem: Andamento;
  agora: Date;
  compacto?: boolean;
}) {
  const info = andamento(viagem, agora);
  const label = info.finalizada
    ? "Finalizada"
    : info.situacao === "atrasada"
      ? "Atrasada"
      : info.inicio
        ? "Iniciada"
        : "Aguardando início";
  return (
    <div
      className={cn(
        "space-y-1.5 rounded-md border p-3 text-sm",
        info.finalizada
          ? "border-blue-300 bg-blue-50 text-blue-950 dark:bg-blue-950/30 dark:text-blue-100"
          : info.atraso > 0
            ? "border-red-300 bg-red-50 text-red-950 dark:bg-red-950/30 dark:text-red-100"
            : info.inicio
              ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-100"
              : "bg-muted/40",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{label}</strong>
        {info.dias !== null && (
          <span className="font-mono font-semibold">
            Dia {info.dias}
            {viagem.prazo_dias ? ` de ${viagem.prazo_dias}` : ""}
          </span>
        )}
      </div>
      {info.atraso > 0 ? (
        <p className="font-medium">
          {info.atraso} {info.atraso === 1 ? "dia" : "dias"} de atraso
          {info.finalizada ? " na conclusão" : ""}
        </p>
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
