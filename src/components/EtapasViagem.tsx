import { CalendarDays, Plane, Ship, Truck } from "lucide-react";
import { formatDateBR } from "@/lib/viagens";
import type { Viagem } from "@/lib/viagens-api";

export function EtapasViagem({ viagem }: { viagem: Viagem }) {
  const IconeModal = { Rodoviário: Truck, Aquaviário: Ship, Aéreo: Plane }[viagem.modal];
  const eventos = (viagem.acompanhamento ?? []).filter((evento) =>
    ["inicio", "status", "reabertura", "correcao_inicio"].includes(evento.tipo));
  const etapas = eventos.slice(-8);
  return (
    <section className="rounded-xl border bg-card p-4" aria-label="Etapas do transporte">
      <h3 className="mb-4 font-semibold">Etapas do transporte</h3>
      <ol className="space-y-0">
        <li className="flex gap-3 pb-4">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
            <CalendarDays className="size-4" aria-hidden="true" />
          </span>
          <div><p className="text-sm font-medium">Saída informada no cadastro</p><p className="text-xs text-muted-foreground">{formatDateBR(viagem.data)}</p></div>
        </li>
        {etapas.map((evento) => {
          const Icon = evento.status === "Trecho-fluvial" ? Ship : IconeModal;
          const titulo = evento.tipo === "correcao_inicio" ? "Data de início corrigida"
            : evento.tipo === "reabertura" ? "Viagem reaberta" : evento.status;
          return <li key={evento.id} className="relative flex gap-3 border-l border-border pb-4 pl-4 last:pb-0">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Icon className="size-4" aria-hidden="true" /></span>
            <div className="min-w-0"><p className="text-sm font-medium">{titulo}</p>
              <p className="text-xs text-muted-foreground">{formatDateBR(evento.dia)} · {evento.status === "Trecho-fluvial" ? "Fluvial" : viagem.modal}</p>
              {evento.observacao && <p className="mt-1 break-words text-xs text-muted-foreground">{evento.observacao}</p>}
            </div>
          </li>;
        })}
        {!etapas.length && <li className="flex gap-3 text-sm text-muted-foreground">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><IconeModal className="size-4" aria-hidden="true" /></span>
          <div><p>{viagem.status_viagem}</p><p className="text-xs">{viagem.inicio_em ? `Início em ${formatDateBR(viagem.inicio_em)}` : "Aguardando registro de início"}</p></div>
        </li>}
      </ol>
      {eventos.length > 8 && <p className="mt-3 text-xs text-muted-foreground">Exibindo as 8 últimas etapas. O histórico completo está no acompanhamento.</p>}
    </section>
  );
}
