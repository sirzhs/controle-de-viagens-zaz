import { cn } from "@/lib/utils";

const styles: Record<string, string> = {
  Aguardando: "bg-warning/25 text-warning-foreground border-warning/50",
  "Em viagem": "bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/30 dark:text-emerald-200",
  "Trecho-fluvial": "bg-primary/10 text-primary border-primary/40",
  Atrasada: "bg-red-50 text-red-800 border-red-300 dark:bg-red-950/30 dark:text-red-200",
  Finalizado: "bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/30 dark:text-blue-200",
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
