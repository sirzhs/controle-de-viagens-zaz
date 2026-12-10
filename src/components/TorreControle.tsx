import { useMemo, useState } from "react";
import { ArrowUpRight, CircleCheck, RadioTower } from "lucide-react";
import { resumoOperacao } from "@/lib/torre-controle";
import { MODAIS } from "@/lib/viagens";
import type { Viagem } from "@/lib/viagens-api";

export function TorreControle({ viagens, agora, onOpen, onBase }: { viagens: Viagem[]; agora: Date; onOpen: (id: string) => void; onBase: (base: string) => void }) {
  const resumo = useMemo(() => resumoOperacao(viagens, agora), [viagens, agora]);
  const [tipo, setTipo] = useState("");
  const [limite, setLimite] = useState(8);
  const motivos = [...new Set(resumo.pendencias.flatMap(p => p.itens.map(i => i.motivo)))];
  const pendencias = resumo.pendencias.filter(p => !tipo || p.itens.some(i => i.motivo === tipo));
  return <section aria-label="Torre de controle" className="torre-controle overflow-hidden rounded-2xl border bg-card">
    <div className="torre-cabecalho flex flex-wrap items-center justify-between gap-4 p-5">
      <div><p className="mb-2 flex items-center gap-2 text-xs uppercase tracking-widest"><RadioTower className="size-4" aria-hidden="true" /> Torre de controle</p><h2 className="text-xl font-semibold">Sua operação, por prioridade</h2><p className="mt-1 text-xs opacity-80">Dados registrados • Atualização automática a cada minuto</p></div>
      <div className="flex flex-wrap gap-6"><div><strong className="block text-3xl tabular-nums">{resumo.pendencias.length}</strong><span className="text-xs">viagens com pendências</span></div><div><strong className="block text-3xl tabular-nums">{resumo.avaliadas ? `${Math.round(resumo.noPrazo / resumo.avaliadas * 100)}%` : "—"}</strong><span className="text-xs">conclusões no prazo</span><p className="text-xs opacity-75">{resumo.avaliadas} de {resumo.concluidas} conclusões avaliáveis</p></div></div>
    </div>
    <div className="grid divide-y xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] xl:divide-x xl:divide-y-0">
      <section aria-label="Central de pendências" className="min-w-0 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">Central de pendências <span className="text-muted-foreground">({pendencias.length})</span></h3><select aria-label="Tipo de pendência" className="h-9 max-w-full rounded-lg border bg-card px-2 text-xs" value={tipo} onChange={e => {setTipo(e.target.value);setLimite(8);}}><option value="">Todas as pendências</option>{motivos.map(m => <option key={m}>{m}</option>)}</select></div>
        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">{pendencias.slice(0, limite).map(({ viagem: v, itens }) => <button key={v.id} type="button" onClick={() => onOpen(v.id)} className="torre-pendencia block w-full rounded-xl border p-3 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="flex items-center justify-between gap-2"><strong className="break-all text-sm">MC {v.mc}</strong><ArrowUpRight className="size-4 shrink-0 text-primary" aria-hidden="true" /></span><span className="mt-1 block text-xs text-muted-foreground">{[v.via_uf,...v.trecho].join(" → ")} · {v.base?.split(" - ").at(-1) || "Sem base"}</span>
          <span className="mt-2 flex flex-wrap gap-1">{itens.map(i => <span key={i.motivo} className={`rounded-md px-2 py-1 text-[11px] ${i.prioridade === 3 ? "bg-destructive/10 text-destructive" : "bg-muted text-foreground"}`}>{i.motivo}</span>)}</span>
        </button>)}{!pendencias.length && <p className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><CircleCheck className="size-5" /> Nenhuma pendência neste recorte.</p>}</div>
        {pendencias.length > limite && <button className="mt-3 text-sm font-medium text-primary hover:underline" onClick={() => setLimite(limite+20)}>Mostrar mais {Math.min(20,pendencias.length-limite)} viagens</button>}
      </section>
      <section aria-label="Desempenho por base" className="min-w-0 p-4 sm:p-5"><h3 className="mb-3 font-semibold">Operação por base</h3><p className="mb-3 text-xs text-muted-foreground">Selecione uma base para filtrar o painel.</p><div className="max-h-60 space-y-1 overflow-y-auto">{resumo.bases.map(b => <button key={b.nome} disabled={b.nome === "Base não informada"} onClick={() => onBase(b.nome)} className="flex w-full items-center justify-between gap-3 rounded-lg p-2 text-left hover:bg-muted disabled:cursor-default"><span className="min-w-0"><span className="block text-sm font-medium">{b.nome.split(" - ").at(-1)}</span><span className="text-xs text-muted-foreground">{b.ativas} ativas · {b.pendentes} com pendências</span></span><span className={`shrink-0 text-xs ${b.atrasadas ? "text-destructive" : "text-muted-foreground"}`}>{b.atrasadas} atrasadas</span></button>)}</div>
        <div className="mt-4 grid grid-cols-3 gap-2 border-t pt-4">{MODAIS.map(modal => <div key={modal} className="rounded-lg bg-muted/60 p-2"><strong className="block text-lg tabular-nums">{viagens.filter(v=>v.modal===modal && v.status_viagem!=="Finalizado").length}</strong><span className="text-[11px] text-muted-foreground">{modal} · ativas</span></div>)}</div><p className="mt-3 text-[11px] text-muted-foreground">Pontualidade considera apenas viagens concluídas com início, prazo e conclusão registrados.</p>
      </section>
    </div>
  </section>;
}
