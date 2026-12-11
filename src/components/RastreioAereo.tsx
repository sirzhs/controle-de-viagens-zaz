import { ArrowUpRight, Copy, Plane } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
export const SERVICOS_AEREOS = [
  { nome: "LATAM Cargo", url: "https://www.latamcargo.com/pt/trackshipment", orientacao: "Selecione o tipo de envio e informe o prefixo e os 8 dígitos do AWB, mantendo os zeros à esquerda." },
  { nome: "Azul Logística", url: "https://www.azullogistica.com.br/", orientacao: "Acesse o rastreamento no portal da Azul e informe o código que consta no documento da carga." },
] as const;
export function RastreioAereo({ awb, compacto = false }: { awb?: string | null | undefined; compacto?: boolean }) {
  return <section aria-label="Rastreio aéreo" className={compacto ? "space-y-3" : "rounded-2xl border bg-card p-5 sm:p-7 space-y-5"}>
    {!compacto && <div><h3 className="flex items-center gap-2 text-2xl font-semibold"><Plane className="text-primary" aria-hidden="true" />Rastreio aéreo</h3><p className="mt-2 text-sm text-muted-foreground">Consulte a carga nos portais das transportadoras.</p></div>}
    {awb && <div className="flex flex-wrap items-center gap-3"><span className="text-sm">AWB / código: <strong className="font-mono">{awb}</strong></span><Button type="button" variant="outline" size="sm" onClick={async () => {
      try { await navigator.clipboard.writeText(awb); toast.success("Código copiado."); }
      catch { toast.error("Não foi possível copiar. Selecione o código e copie manualmente."); }
    }}><Copy aria-hidden="true" />Copiar código aéreo</Button></div>}
    <div className={compacto ? "flex flex-wrap gap-2" : "grid gap-4 md:grid-cols-2"}>{SERVICOS_AEREOS.map(s => <div key={s.nome} className={compacto ? "" : "rounded-xl border bg-muted/30 p-5"}>
      {!compacto && <><h4 className="font-semibold">{s.nome}</h4><p className="my-3 text-sm leading-relaxed text-muted-foreground">{s.orientacao}</p></>}
      <Button asChild variant="outline"><a href={s.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Rastrear na {s.nome}<ArrowUpRight aria-hidden="true" /><span className="sr-only"> — abre em nova aba</span></a></Button>
    </div>)}</div>
    {!compacto && <p className="text-xs leading-relaxed text-muted-foreground">Copie o código salvo na viagem e informe no portal escolhido. Os links não enviam dados automaticamente; o status é consultado no site da transportadora.</p>}
  </section>;
}
