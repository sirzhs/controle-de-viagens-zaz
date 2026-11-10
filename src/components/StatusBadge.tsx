import { cn } from "@/lib/utils";

const styles: Record<string, string> = {
  Aguardando: "bg-warning/25 text-warning-foreground border-warning/50",
  "Em viagem": "bg-info/15 text-info border-info/40",
  "Trecho-fluvial": "bg-primary/10 text-primary border-primary/40",
  Finalizado: "bg-success/15 text-success border-success/40",
  Pendente: "bg-warning/25 text-warning-foreground border-warning/50",
  Emitido: "bg-success/15 text-success border-success/40",
  Cancelado: "bg-destructive/10 text-destructive border-destructive/40",
  "Não se aplica": "bg-muted text-muted-foreground border-border",
};

export function StatusBadge({ value, className }: { value: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium", styles[value], className)}>
      {value}
    </span>
  );
}
