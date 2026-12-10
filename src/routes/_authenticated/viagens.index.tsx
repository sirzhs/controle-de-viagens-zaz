import { FerramentasOperacao } from "@/components/FerramentasOperacao";
import { CentralNotificacoes } from "@/components/CentralNotificacoes";
import { avisosViagem } from "@/lib/notificacoes";
import { ImportarPlanilha } from "@/components/ImportarPlanilha";
import { RelatoriosDocumentos } from "@/components/RelatoriosDocumentos";
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowUpRight, Plane, Layers3, CheckCircle2, Clock3, Columns3, FileSpreadsheet, FileText, Hourglass, List, Loader2, Plus, Route as RouteIcon, Search, Ship, SlidersHorizontal, Truck } from "lucide-react";
import { toast } from "sonner";
import { usePapel, usePermissao } from "@/lib/acesso-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ModalBadge } from "@/components/AndamentoViagem";
import { DetalhesViagemPainel } from "@/components/DetalhesViagemPainel";
import { TorreControle } from "@/components/TorreControle";
import { VisoesFiltrosViagens } from "@/components/VisoesFiltrosViagens";
import { AtualizacaoViagem, PrazoViagem, TabelaViagens } from "@/components/TabelaViagens";
import { useAgora } from "@/hooks/use-agora";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/StatusBadge";
import { listViagens, updateViagem, type Viagem } from "@/lib/viagens-api";
import { BASES, MODAIS, STATUS_VIAGEM, UFS, formatDateBR, formatPlaca, rotuloTipoMc, temDoisDocumentos } from "@/lib/viagens";
import {
  COLUNAS_LISTA, correspondeAlerta, filtrosIniciais, filtrarViagens, lerPreferenciasPainel,
  salvarPreferenciasPainel, type ColunaLista, type FiltrosViagens,
} from "@/lib/viagens-painel";

export const Route = createFileRoute("/_authenticated/viagens/")({
  head: () => ({ meta: [{ title: "Viagens · Controle de Viagens" }, { name: "robots", content: "noindex" }] }),
  component: Lista,
});

const sel = "h-10 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const situacoes = [
  { valor: "no_prazo", nome: "Iniciadas no prazo" },
  { valor: "atrasada", nome: "Atrasadas" },
  { valor: "finalizada", nome: "Finalizadas" },
  { valor: "aguardando", nome: "Aguardando início" },
  { valor: "sem_prazo", nome: "Iniciadas sem prazo" },
];
const filtrosDeStatus = {
  Aguardando: { Icon: Hourglass },
  "Em viagem": { Icon: Truck },
  "Trecho-fluvial": { Icon: Ship },
  Atrasada: { Icon: Clock3 },
  Finalizado: { Icon: CheckCircle2 },
};
const fases = [
  { valor: "todas", nome: "Todas" },
  { valor: "planejadas", nome: "Planejadas" },
  { valor: "andamento", nome: "Em andamento" },
  { valor: "concluidas", nome: "Concluídas" },
];
const alertas = [
  { valor: "atrasada", nome: "Atrasadas", Icon: AlertTriangle },
  { valor: "vence_hoje", nome: "Vencem hoje", Icon: Clock3 },
  { valor: "sem_prazo", nome: "Sem prazo", Icon: Hourglass },
  { valor: "sem_atualizacao", nome: "Sem atualização há 24h", Icon: SlidersHorizontal },
];

function Lista() {
  const agora = useAgora();
  const admin = usePapel() === "admin";
  const visualizar = usePermissao("visualizar");
  const cadastrar = usePermissao("cadastrar");
  const atualizarStatus = usePermissao("atualizar_status");
  const qc = useQueryClient();
  const [atualizando, setAtualizando] = useState<string | null>(null);
  const [exportando, setExportando] = useState<"pdf" | "xlsx" | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [aba, setAba] = useState<"viagens" | "documentos" | "relatorios" | "avisos" | "ferramentas">("viagens");
  const [avancados, setAvancados] = useState(false);
  const [preferencias, setPreferencias] = useState(lerPreferenciasPainel);
  const [f, setF] = useState({ ...filtrosIniciais });
  const q = useQuery({ queryKey: ["viagens"], queryFn: listViagens, enabled: visualizar, refetchInterval: 60_000 });
  useEffect(() => salvarPreferenciasPainel(preferencias), [preferencias]);
  const set = (k: keyof FiltrosViagens, v: string) => setF((p) => ({ ...p, [k]: v }));
  const bases = useMemo(() => [...new Set([...BASES, ...(q.data ?? []).map((viagem) => viagem.base).filter((base): base is string => !!base)])], [q.data]);
  const contexto = useMemo(() => filtrarViagens(q.data ?? [], { ...f, alerta: "", fase: "todas", status: "", situacao: "" }, agora), [q.data, f, agora]);
  const rows = useMemo(() => filtrarViagens(q.data ?? [], f, agora), [q.data, f, agora]);
  const contextoModais = useMemo(() => filtrarViagens(q.data ?? [], { ...f, modal: "", fase: "todas", status: "", situacao: "", alerta: "" }, agora), [q.data, f, agora]);
  const avisosPendentes = useMemo(() => (q.data ?? []).flatMap(v => avisosViagem(v, agora)).filter(a => !a.tratado).length, [q.data, agora]);
  const counts = STATUS_VIAGEM.map((status) => [status, (q.data ?? []).filter((viagem) => viagem.status_viagem === status).length] as const);
  const filtrosAtivos = Object.entries(f).some(([chave, valor]) => chave === "fase" ? valor !== "todas" : !!valor);

  async function changeStatus(viagem: Viagem, status: Viagem["status_viagem"]) {
    if (atualizando) return;
    setAtualizando(viagem.id);
    try {
      await updateViagem(viagem.id, { status_viagem: status });
      await qc.invalidateQueries({ queryKey: ["viagens"] });
      toast.success(`MC ${viagem.mc}: ${status}`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setAtualizando(null);
    }
  }

  async function exportar(formato: "pdf" | "xlsx") {
    setExportando(formato);
    try {
      const { exportarViagens } = await import("@/lib/viagens-export");
      await exportarViagens(rows, formato);
    } catch {
      toast.error(`Não foi possível exportar em ${formato === "pdf" ? "PDF" : "Excel"}.`);
    } finally {
      setExportando(null);
    }
  }

  if (!visualizar) return <section className="space-y-3"><h1 className="text-xl font-semibold">Viagens</h1>
    <p className="text-sm text-muted-foreground">Seu acesso atual não permite visualizar a lista de viagens.</p>
    {cadastrar && <Button asChild><Link to="/viagens/nova">Nova viagem</Link></Button>}
  </section>;

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><p className="mb-1 text-xs font-medium uppercase tracking-widest text-muted-foreground">Operação ZAZ</p><h1 className="text-2xl font-semibold tracking-tight">Central de viagens</h1></div>
      <div className="flex flex-wrap gap-2">{admin && <ImportarPlanilha />}{cadastrar && <Button asChild className="h-10 rounded-lg"><Link to="/viagens/nova"><Plus aria-hidden="true" /> Nova viagem</Link></Button>}</div>
    </header>

    <nav className="console-modules flex flex-wrap gap-2" aria-label="Módulos da operação">{(["viagens","avisos","documentos","relatorios","ferramentas"] as const).map(a => <button type="button" key={a} aria-pressed={aba===a} onClick={()=>setAba(a)} className="rounded-lg border bg-card px-4 py-2 text-sm font-medium aria-pressed:bg-primary aria-pressed:text-primary-foreground">{{viagens:"Operação",documentos:"Documentos",relatorios:"Relatórios",ferramentas:"Ferramentas",avisos:`Notificações (${avisosPendentes})`}[a]}</button>)}</nav>

    {aba !== "ferramentas" && <>
    <section aria-label="Modal da operação" className="console-transport-grid grid grid-cols-2 gap-2 lg:grid-cols-4">
      {[{valor:"",nome:"Todos os transportes",Icon:Layers3},{valor:"Rodoviário",nome:"Rodoviário",Icon:Truck},{valor:"Aquaviário",nome:"Fluvial",Icon:Ship},{valor:"Aéreo",nome:"Aéreo",Icon:Plane}].map(({valor,nome,Icon}) => {
        const total = contextoModais.filter(v => !valor || v.modal === valor).length;
        return <button key={valor} type="button" aria-label={`Cargas: ${nome}`} aria-pressed={f.modal === valor} className="console-transport flex min-w-0 items-center gap-3 rounded-xl border bg-card p-4 text-left" onClick={() => setF(anterior => ({...anterior,modal:valor,fase:"todas",status:"",situacao:"",alerta:""}))}>
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="size-5" aria-hidden="true"/></span><span className="min-w-0 flex-1 text-sm font-medium">{nome}</span><strong className="text-xl tabular-nums">{q.data ? total : "—"}</strong>
        </button>;
      })}
    </section>
    <p className="text-xs text-muted-foreground">Separação pelo modal principal do cadastro. Fluvial corresponde a Aquaviário; os trechos multimodais continuam no acompanhamento.</p>

    <div className="console-phases flex flex-wrap gap-1 border-b" role="group" aria-label="Etapas da operação">
      {fases.map((fase) => {
        const quantidade = filtrarViagens(contexto, { ...filtrosIniciais, fase: fase.valor }, agora).length;
        return <button key={fase.valor} type="button" aria-pressed={f.fase === fase.valor} onClick={() => setF((anterior) => ({ ...anterior, fase: fase.valor, status: "", situacao: "", alerta: "" }))}>
          {fase.nome}<span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs tabular-nums">{q.data ? quantidade : "—"}</span>
        </button>;
      })}
    </div>

    <section aria-label="Alertas da operação" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {alertas.map(({ valor, nome, Icon }) => {
        const total = contexto.filter((viagem) => correspondeAlerta(viagem, valor, agora)).length;
        return <button key={valor} type="button" aria-label={nome} aria-pressed={f.alerta === valor}
          className="console-alert flex min-w-0 items-center gap-3 rounded-lg border bg-card p-3 text-left"
          onClick={() => setF((anterior) => ({ ...anterior, fase: "todas", status: "", situacao: "", alerta: anterior.alerta === valor ? "" : valor }))}>
          <Icon className={cn("size-4 shrink-0", valor === "atrasada" && total ? "text-destructive" : "text-primary")} aria-hidden="true" />
          <span className="min-w-0 flex-1 text-xs text-muted-foreground">{nome}</span><strong className="text-xl font-semibold tabular-nums">{q.data ? total : "—"}</strong>
        </button>;
      })}
    </section>

    <section aria-label="Filtros e exportação" className="space-y-3 rounded-xl border bg-card p-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <label className="relative md:col-span-2"><span className="sr-only">Buscar</span><Search className="absolute left-3 top-3 size-4 text-muted-foreground" aria-hidden="true" />
          <Input placeholder="MC, MDF, motorista ou placa" className="h-10 pl-9" value={f.q} onChange={(event) => set("q", event.target.value)} />
        </label>
        <select aria-label="Base" className={sel} value={f.base} onChange={(event) => set("base", event.target.value)}><option value="">Todas as bases</option>{bases.map((base) => <option key={base}>{base}</option>)}</select>
        <select aria-label="Modal" className={sel} value={f.modal} onChange={(event) => set("modal", event.target.value)}><option value="">Todos os modais</option>{MODAIS.map((modal) => <option key={modal}>{modal}</option>)}</select>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" aria-expanded={avancados} aria-controls="filtros-avancados" onClick={() => setAvancados(!avancados)}><SlidersHorizontal aria-hidden="true" /> Filtros avançados</Button>
        <VisoesFiltrosViagens filtros={f} onApply={(filtros) => { setF(filtros); setAvancados(true); }} />
        {filtrosAtivos && <Button type="button" variant="ghost" onClick={() => setF({ ...filtrosIniciais })}>Limpar filtros</Button>}
        {admin && <div className="flex flex-wrap gap-2 xl:ml-auto">{(["pdf", "xlsx"] as const).map((formato) => {
          const Icon = formato === "pdf" ? FileText : FileSpreadsheet;
          return <Button key={formato} variant="outline" disabled={!rows.length || !!exportando} onClick={() => void exportar(formato)}>
            {exportando === formato ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Icon aria-hidden="true" />}{formato === "pdf" ? "PDF" : "Excel"}
          </Button>;
        })}</div>}
      </div>
      {avancados && <div id="filtros-avancados" className="grid gap-3 border-t pt-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="space-y-1 text-xs text-muted-foreground">Saída a partir de<Input aria-label="Data inicial" type="date" value={f.de} onChange={(event) => set("de", event.target.value)} /></label>
        <label className="space-y-1 text-xs text-muted-foreground">Saída até<Input aria-label="Data final" type="date" value={f.ate} onChange={(event) => set("ate", event.target.value)} /></label>
        <label className="space-y-1 text-xs text-muted-foreground">Status da viagem<select aria-label="Status da viagem" className={sel} value={f.status} onChange={(event) => set("status", event.target.value)}><option value="">Todos os status</option>{counts.map(([status, total]) => <option key={status} value={status}>{status} ({total})</option>)}</select></label>
        <label className="space-y-1 text-xs text-muted-foreground">Situação do prazo<select aria-label="Situação do prazo" className={sel} value={f.situacao} onChange={(event) => set("situacao", event.target.value)}><option value="">Todas as situações</option>{situacoes.map((item) => <option key={item.valor} value={item.valor}>{item.nome}</option>)}</select></label>
        <label className="space-y-1 text-xs text-muted-foreground">Origem<select aria-label="Origem" className={sel} value={f.origem} onChange={(event) => set("origem", event.target.value)}><option value="">Toda origem</option>{UFS.map((uf) => <option key={uf}>{uf}</option>)}</select></label>
      </div>}
    </section>

    </>}

    {q.isSuccess && aba === "viagens" && <TorreControle viagens={contexto} agora={agora} onOpen={setSelectedId} onBase={(base) => setF(anterior => ({ ...anterior, base, fase: "todas", status: "", situacao: "", alerta: "" }))} />}

    {aba === "viagens" && <div className="flex flex-wrap items-center justify-between gap-3">
      <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{q.data ? `${rows.length} de ${q.data.length} viagens` : "Carregando viagens…"}</p>
      <div className="flex flex-wrap items-center gap-3">
        {preferencias.modo === "lista" && <details className="relative"><summary className="cursor-pointer rounded-lg border bg-card px-3 py-2 text-sm">Colunas</summary>
          <fieldset className="absolute right-0 z-20 mt-2 grid w-60 gap-2 rounded-lg border bg-card p-4 shadow-lg"><legend className="sr-only">Colunas opcionais da lista</legend>
            {(Object.keys(COLUNAS_LISTA) as ColunaLista[]).map((campo) => <label key={campo} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={preferencias.colunas.includes(campo)} onChange={(event) => setPreferencias((anterior) => ({
                ...anterior, colunas: event.target.checked ? [...anterior.colunas, campo] : anterior.colunas.filter((coluna) => coluna !== campo),
              }))} />{COLUNAS_LISTA[campo]}
            </label>)}
          </fieldset>
        </details>}
        <div className="inline-flex rounded-lg border bg-card p-1" role="group" aria-label="Visualização das viagens">
          {(["lista", "quadro"] as const).map((modo) => {
            const Icon = modo === "lista" ? List : Columns3;
            return <button key={modo} type="button" aria-pressed={preferencias.modo === modo} className="inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm aria-pressed:bg-primary aria-pressed:text-primary-foreground" onClick={() => setPreferencias((anterior) => ({ ...anterior, modo }))}><Icon className="size-4" aria-hidden="true" />{modo === "lista" ? "Lista" : "Quadro"}</button>;
          })}
        </div>
      </div>
    </div>}

    {aba === "ferramentas" ? <FerramentasOperacao /> : q.isPending ? <p role="status" className="flex items-center justify-center gap-2 py-12 text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true" /> Carregando…</p>
      : q.isError ? <div role="alert" className="space-y-3 rounded-xl border bg-card p-6"><p>{q.error.message}</p><Button variant="outline" onClick={() => void q.refetch()}>Tentar novamente</Button></div>
      : aba === "avisos" ? <CentralNotificacoes viagens={contexto} agora={agora} onOpen={setSelectedId} />
      : aba !== "viagens" ? <RelatoriosDocumentos viagens={rows} agora={agora} aba={aba} admin={admin} onOpen={setSelectedId} />
      : !rows.length ? <div className="rounded-xl border border-dashed bg-card p-8 text-center"><RouteIcon className="mx-auto mb-3 size-6 text-primary" aria-hidden="true" /><p className="font-medium">{q.data.length ? "Nenhuma viagem corresponde aos filtros" : "Nenhuma viagem cadastrada"}</p>{filtrosAtivos && <Button className="mt-4" variant="outline" onClick={() => setF({ ...filtrosIniciais })}>Limpar filtros</Button>}</div>
      : preferencias.modo === "lista" ? <TabelaViagens viagens={rows} agora={agora} colunas={preferencias.colunas} ocupado={!!atualizando} podeAtualizar={atualizarStatus} onOpen={setSelectedId} onStatus={changeStatus} />
      : <div className={cn("viagens-quadro grid items-start gap-4", !f.status && "md:grid-cols-2 xl:grid-cols-4")}>
        {STATUS_VIAGEM.filter((status) => !f.status || status === f.status).map((status) => {
          const viagens = rows.filter((viagem) => viagem.status_viagem === status);
          const { Icon } = filtrosDeStatus[status];
          return <section key={status} aria-label={status} className={cn("min-w-0 rounded-xl border bg-muted/70 p-3", status === "Finalizado" && !f.status && "md:col-span-2 xl:col-span-4")}>
            <h3 className="mb-3 flex items-center justify-between gap-2 text-sm font-semibold"><span className="flex items-center gap-2"><Icon className="size-4 text-primary" aria-hidden="true" />{status}</span><span className="rounded bg-card px-2 py-1 text-xs tabular-nums">{viagens.length}</span></h3>
            {viagens.length ? <ul className={cn("space-y-3", (f.status || status === "Finalizado") && "sm:grid sm:grid-cols-2 sm:gap-3 sm:space-y-0 xl:grid-cols-4")}>{viagens.map((viagem) => <CartaoViagem key={viagem.id} viagem={viagem} agora={agora} atualizarStatus={atualizarStatus} ocupado={!!atualizando} onStatus={changeStatus} onOpen={setSelectedId} />)}</ul> : <p className="py-4 text-center text-xs text-muted-foreground">Nenhuma viagem nesta etapa</p>}
          </section>;
        })}
      </div>}
    <DetalhesViagemPainel id={selectedId} onClose={() => setSelectedId(null)} />
  </div>;
}
function CartaoViagem({ viagem, agora, atualizarStatus, ocupado = false, onStatus, onOpen }: {
  viagem: Viagem;
  agora: Date;
  atualizarStatus: boolean;
  ocupado?: boolean;
  onOpen: (id: string) => void;
  onStatus: (viagem: Viagem, status: Viagem["status_viagem"]) => Promise<void>;
}) {
  const r = viagem;
  const rota = [r.via_uf, ...r.trecho].filter(Boolean).join(" → ");
  const placas = [formatPlaca(r.placa_cavalo), formatPlaca(r.placa_carreta)].filter((placa) => placa !== "—").join(" / ");
  return (
    <li className="viagem-quadro-card min-w-0 space-y-4 rounded-xl border bg-card p-4 shadow-sm">
      <div className="space-y-3">
        <div className="min-w-0 space-y-1">
          <button type="button" onClick={() => onOpen(r.id)}
            className="inline-flex max-w-full items-center gap-1.5 rounded text-lg font-semibold tracking-tight text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="break-all">{temDoisDocumentos(r.mc) ? "2 MC" : "MC"} {r.mc}</span><ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <ModalBadge modal={r.modal} />
            <span className="text-sm text-muted-foreground">{rotuloTipoMc(r.tipo_mc)} · {formatDateBR(r.data)}</span>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            CIOT <StatusBadge value={r.status_ciot} />
          </div>
          {atualizarStatus && r.status_viagem !== "Finalizado" ? (
            <select aria-label={`Status da viagem MC ${r.mc}`} className="h-10 w-full min-w-0 rounded-lg border border-input bg-card px-2 text-xs" value={r.status_viagem} disabled={ocupado}
              onChange={(e) => onStatus(r, e.target.value as Viagem["status_viagem"])}>
              {STATUS_VIAGEM.map((status) => <option key={status}>{status}</option>)}
            </select>
          ) : <StatusBadge value={r.status_viagem} />}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-3 border-t pt-3 text-sm">
        <div className="col-span-2 min-w-0">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><RouteIcon className="size-3.5" aria-hidden="true" /> Rota</dt>
          <dd className="mt-0.5 break-words font-semibold">{rota || "—"}</dd>
          {r.base && <dd className="break-words text-xs text-muted-foreground">Base {r.base}</dd>}
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-medium text-muted-foreground">Motorista</dt>
          <dd className="mt-0.5 break-words font-semibold">{r.motorista_nome ?? "—"}</dd>
          {r.motorista_cpf && <dd className="break-words text-xs text-muted-foreground">{r.motorista_cpf}</dd>}
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-medium text-muted-foreground">{temDoisDocumentos(r.mdf) ? "2 MDF" : "MDF"}</dt>
          <dd className="mt-0.5 break-words font-semibold">{r.mdf ?? "—"}</dd>
          {placas && <dd className="break-words text-xs text-muted-foreground">Placas {placas}</dd>}
        </div>
      </dl>
      <div className="flex items-end justify-between gap-2 border-t pt-3">
        <PrazoViagem viagem={r} agora={agora} />
        <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => onOpen(r.id)}>Detalhes</button>
      </div>
      <p className="text-xs text-muted-foreground">Atualização <AtualizacaoViagem viagem={r} /></p>
    </li>
  );
}
