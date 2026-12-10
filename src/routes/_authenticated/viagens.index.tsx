import { usePapel, usePermissao } from "@/lib/acesso-client";
import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Clock3, FileSpreadsheet, FileText, Hourglass, Loader2, Plus, Route as RouteIcon, Search, Ship, SlidersHorizontal, Truck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AndamentoViagem, ModalBadge } from "@/components/AndamentoViagem";
import { useAgora } from "@/hooks/use-agora";
import { andamento } from "@/lib/acompanhamento";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/StatusBadge";
import { listViagens, updateViagem, type Viagem } from "@/lib/viagens-api";
import { BASES, MODAIS, STATUS_VIAGEM, UFS, formatDateBR, formatPlaca, rotuloTipoMc, temDoisDocumentos } from "@/lib/viagens";

export const Route = createFileRoute("/_authenticated/viagens/")({
  head: () => ({ meta: [{ title: "Viagens · Controle de Viagens" }, { name: "robots", content: "noindex" }] }),
  component: Lista,
});

const sel = "h-10 min-w-0 rounded-lg border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const filtrosIniciais = { q: "", de: "", ate: "", modal: "", status: "", origem: "", base: "", situacao: "" };

const situacoes = [
  { valor: "no_prazo", nome: "Iniciadas no prazo", icone: Truck, cor: "bg-emerald-100 text-emerald-800" },
  { valor: "atrasada", nome: "Atrasadas", icone: Clock3, cor: "bg-rose-100 text-rose-800" },
  { valor: "finalizada", nome: "Finalizadas", icone: CheckCircle2, cor: "bg-blue-100 text-blue-800" },
  { valor: "aguardando", nome: "Aguardando início", icone: Hourglass, cor: "bg-amber-100 text-amber-900" },
];

const filtrosDeStatus = {
  Aguardando: { Icon: Hourglass, cor: "bg-amber-300 text-amber-950 hover:bg-amber-400 aria-pressed:bg-amber-400" },
  "Em viagem": { Icon: Truck, cor: "bg-emerald-700 text-white hover:bg-emerald-800 aria-pressed:bg-emerald-800" },
  "Trecho-fluvial": { Icon: Ship, cor: "bg-cyan-700 text-white hover:bg-cyan-800 aria-pressed:bg-cyan-800" },
  Atrasada: { Icon: Clock3, cor: "bg-red-700 text-white hover:bg-red-800 aria-pressed:bg-red-800" },
  Finalizado: { Icon: CheckCircle2, cor: "bg-blue-700 text-white hover:bg-blue-800 aria-pressed:bg-blue-800" },
};

function Lista() {
  const agora = useAgora();
  const admin = usePapel() === "admin";
  const visualizar = usePermissao("visualizar");
  const cadastrar = usePermissao("cadastrar");
  const atualizarStatus = usePermissao("atualizar_status");
  const qc = useQueryClient();
  const [exportando, setExportando] = useState<"pdf" | "xlsx" | null>(null);
  const q = useQuery({ queryKey: ["viagens"], queryFn: listViagens, enabled: visualizar, refetchInterval: 60_000 });
  const [f, setF] = useState(filtrosIniciais);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const bases = useMemo(() => {
    const cadastradas = new Set(BASES);
    for (const { base } of q.data ?? []) {
      if (base) cadastradas.add(base);
    }
    return [...cadastradas];
  }, [q.data]);

  const rows = useMemo(() => {
    const t = f.q.trim().toUpperCase().replace(/-/g, "");
    return (q.data ?? []).filter((r) => {
      if (t && ![r.mc, r.mdf, r.motorista_nome, r.placa_cavalo, r.placa_carreta].some((x) => x?.toUpperCase().replace(/-/g, "").includes(t))) return false;
      if (f.de && r.data < f.de) return false;
      if (f.ate && r.data > f.ate) return false;
      if (f.situacao && andamento(r, agora).situacao !== f.situacao) return false;
      if (f.modal && r.modal !== f.modal) return false;
      if (f.status && r.status_viagem !== f.status) return false;
      if (f.origem && r.via_uf !== f.origem) return false;
      if (f.base && r.base !== f.base) return false;
      return true;
    });
  }, [q.data, f, agora]);

  const changeStatus = async (r: Viagem, status: Viagem["status_viagem"]) => {
    try {
      await updateViagem(r.id, { status_viagem: status });
      await qc.invalidateQueries({ queryKey: ["viagens"] });
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      toast.success(`MC ${r.mc}: ${status}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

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

  if (!visualizar) return (
    <section className="space-y-3">
      <h1 className="text-xl font-semibold">Viagens</h1>
      <p className="text-sm text-muted-foreground">Seu acesso atual não permite visualizar a lista de viagens.</p>
      {cadastrar && <Button asChild><Link to="/viagens/nova">Nova viagem</Link></Button>}
    </section>
  );

  const counts = STATUS_VIAGEM.map((s) => [s, (q.data ?? []).filter((r) => r.status_viagem === s).length] as const);

  return (
    <div className="space-y-6">
      <section className="viagens-banner relative isolate overflow-hidden rounded-2xl px-5 py-7 text-white shadow-sm sm:px-8 sm:py-9">
        <div className="relative max-w-lg">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Controle de viagens</h1>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-teal-50 sm:max-w-md sm:text-base">
            Acompanhe rotas rodoviárias, aquaviárias e aéreas.
          </p>
          {cadastrar && <Button asChild className="mt-5 h-11 rounded-lg bg-amber-300 px-4 font-semibold text-slate-950 hover:bg-amber-200 focus-visible:ring-white">
            <Link to="/viagens/nova"><Plus aria-hidden="true" /> Nova viagem</Link>
          </Button>}
        </div>
      </section>

      <section aria-label="Situação das viagens" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {situacoes.map(({ valor, nome, icone: Icon, cor }) => {
          const count = (q.data ?? []).filter((viagem) => (!f.modal || viagem.modal === f.modal) && andamento(viagem, agora).situacao === valor).length;
          return <button key={valor} type="button" onClick={() => set("situacao", f.situacao === valor ? "" : valor)}
            className="flex min-w-0 cursor-pointer flex-col items-start gap-3 rounded-xl border bg-card p-3 text-left shadow-sm transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary/5 sm:flex-row sm:items-center sm:p-4"
            aria-pressed={f.situacao === valor}>
            <span className={`rounded-lg p-2 ${cor}`}><Icon className="size-5" aria-hidden="true" /></span>
            <span>
              <span className="block text-xs font-medium text-muted-foreground sm:text-sm">{nome}</span>
              <span className="block text-2xl font-semibold tabular-nums leading-tight">{q.data ? count : "—"}</span>
            </span>
          </button>;
        })}
      </section>

      <section aria-label="Filtros e exportação" className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-semibold"><SlidersHorizontal className="size-4 text-primary" aria-hidden="true" /> Filtros e exportação</h2>
          {Object.values(f).some(Boolean) && (
            <Button type="button" variant="ghost" onClick={() => setF(filtrosIniciais)}>Limpar filtros</Button>
          )}
          {admin && <div className="flex flex-wrap gap-2">
            {(["pdf", "xlsx"] as const).map((formato) => {
              const Icon = formato === "pdf" ? FileText : FileSpreadsheet;
              return <Button key={formato} type="button" variant="outline" className="h-10 rounded-lg bg-card"
                disabled={rows.length === 0 || exportando !== null} onClick={() => exportar(formato)}>
                {exportando === formato ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Icon className={formato === "pdf" ? "text-rose-700" : "text-emerald-700"} aria-hidden="true" />}
                {formato === "pdf" ? "Exportar PDF" : "Exportar Excel (.xlsx)"}
              </Button>;
            })}
          </div>}
        </div>
        <div aria-label="Status da viagem" role="group" className="flex flex-wrap gap-2">
          {counts.map(([status, total]) => {
            const { Icon, cor } = filtrosDeStatus[status];
            return (
              <button key={status} type="button" onClick={() => set("status", f.status === status ? "" : status)}
                className={cn("inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-semibold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 aria-pressed:ring-2 aria-pressed:ring-slate-800 aria-pressed:ring-offset-2", cor)}
                aria-pressed={f.status === status}>
                <Icon className="size-4" aria-hidden="true" />
                <span>{status}</span>
                <span className="rounded-md bg-black/15 px-1.5 py-0.5 text-xs tabular-nums">{q.data ? total : "—"}</span>
              </button>
            );
          })}
        </div>
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-7">
          <div className="relative sm:col-span-3 lg:col-span-2">
            <Search className="absolute left-2.5 top-3 size-4 text-muted-foreground" aria-hidden />
            <Input aria-label="Buscar" placeholder="MC, MDF, motorista ou placa" className="h-10 rounded-lg pl-8" value={f.q} onChange={(e) => set("q", e.target.value)} />
          </div>
          <Input aria-label="Data inicial" type="date" className="h-10 min-w-0 rounded-lg" value={f.de} onChange={(e) => set("de", e.target.value)} />
          <Input aria-label="Data final" type="date" className="h-10 min-w-0 rounded-lg" value={f.ate} onChange={(e) => set("ate", e.target.value)} />
          <select aria-label="Modal" className={sel} value={f.modal} onChange={(e) => set("modal", e.target.value)}>
            <option value="">Todos os modais</option>{MODAIS.map((m) => <option key={m}>{m}</option>)}
          </select>
          <select aria-label="Situação do prazo" className={sel} value={f.situacao} onChange={(e) => set("situacao", e.target.value)}>
            <option value="">Todas as situações</option>
            {situacoes.map((item) => <option key={item.valor} value={item.valor}>{item.nome}</option>)}
            <option value="sem_prazo">Iniciadas sem prazo</option>
          </select>
          <select aria-label="Origem" className={sel} value={f.origem} onChange={(e) => set("origem", e.target.value)}>
            <option value="">Toda origem</option>{UFS.map((m) => <option key={m}>{m}</option>)}
          </select>
          <select aria-label="Base" className={sel} value={f.base} onChange={(e) => set("base", e.target.value)}>
            <option value="">Todas as bases</option>
            {bases.map((base) => <option key={base}>{base}</option>)}
            {f.base && !bases.includes(f.base) && <option value={f.base}>{f.base}</option>}
          </select>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold tracking-tight">Viagens registradas</h2>
        {q.data && <p role="status" aria-live="polite" className="text-sm tabular-nums text-muted-foreground">{rows.length} de {q.data.length} viagens</p>}
      </div>

      {q.isPending ? (
        <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground"><Loader2 className="size-5 animate-spin" /> Carregando…</div>
      ) : q.isError ? (
        <div className="rounded-lg border bg-card p-8 text-center">
          <AlertTriangle className="mx-auto size-8 text-destructive" />
          <p className="mt-2 font-medium">Erro ao carregar viagens</p>
          <p className="text-sm text-muted-foreground">{(q.error as Error).message}</p>
          <Button className="mt-4" variant="outline" onClick={() => q.refetch()}>Tentar novamente</Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed bg-card px-4 py-9 text-center">
          <span className="rounded-xl bg-primary/10 p-3 text-primary"><RouteIcon className="size-6" aria-hidden="true" /></span>
          <p className="mt-3 font-semibold">{q.data.length === 0 ? "Nenhuma viagem cadastrada" : "Nenhuma viagem corresponde aos filtros"}</p>
          {q.data.length > 0 && <Button className="mt-4" type="button" variant="outline" onClick={() => setF(filtrosIniciais)}>Limpar filtros</Button>}
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((viagem) => (
            <CartaoViagem key={viagem.id} viagem={viagem} agora={agora} atualizarStatus={atualizarStatus} onStatus={changeStatus} />
          ))}
        </ul>
      )}
    </div>
  );
}

function CartaoViagem({ viagem, agora, atualizarStatus, onStatus }: {
  viagem: Viagem;
  agora: Date;
  atualizarStatus: boolean;
  onStatus: (viagem: Viagem, status: Viagem["status_viagem"]) => Promise<void>;
}) {
  const r = viagem;
  const rota = [r.via_uf, ...r.trecho].filter(Boolean).join(" → ");
  const placas = [formatPlaca(r.placa_cavalo), formatPlaca(r.placa_carreta)].filter((placa) => placa !== "—").join(" / ");
  return (
    <li className="space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <Link to="/viagens/$id" params={{ id: r.id }}
            className="inline-flex max-w-full items-center gap-1.5 rounded text-lg font-semibold tracking-tight text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="break-all">{temDoisDocumentos(r.mc) ? "2 MC" : "MC"} {r.mc}</span><ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <ModalBadge modal={r.modal} />
            <span className="text-sm text-muted-foreground">{rotuloTipoMc(r.tipo_mc)} · {formatDateBR(r.data)}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            CIOT <StatusBadge value={r.status_ciot} />
          </div>
          {atualizarStatus && r.status_viagem !== "Finalizado" ? (
            <select aria-label={`Status da viagem MC ${r.mc}`} className={sel} value={r.status_viagem}
              onChange={(e) => onStatus(r, e.target.value as Viagem["status_viagem"])}>
              {STATUS_VIAGEM.map((status) => <option key={status}>{status}</option>)}
            </select>
          ) : <StatusBadge value={r.status_viagem} />}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-3 text-sm sm:grid-cols-4">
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
      <AndamentoViagem viagem={r} agora={agora} compacto />
    </li>
  );
}
