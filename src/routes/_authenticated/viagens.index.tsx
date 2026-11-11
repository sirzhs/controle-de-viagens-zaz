import { usePapel, usePermissao } from "@/lib/acesso-client";
import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Download, Loader2, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AndamentoViagem, ModalBadge } from "@/components/AndamentoViagem";
import { useAgora } from "@/hooks/use-agora";
import { andamento } from "@/lib/acompanhamento";
import { StatusBadge } from "@/components/StatusBadge";
import { listViagens, updateViagem, type Viagem } from "@/lib/viagens-api";
import { MODAIS, STATUS_VIAGEM, UFS, formatDateBR, formatPlaca, rotuloTipoMc } from "@/lib/viagens";

export const Route = createFileRoute("/_authenticated/viagens/")({
  head: () => ({ meta: [{ title: "Viagens · Controle de Viagens" }, { name: "robots", content: "noindex" }] }),
  component: Lista,
});

const sel = "h-10 rounded-md border border-input bg-card px-2 text-sm";

function Lista() {
  const agora = useAgora();
  const admin = usePapel() === "admin";
  const visualizar = usePermissao("visualizar");
  const cadastrar = usePermissao("cadastrar");
  const atualizarStatus = usePermissao("atualizar_status");
  const qc = useQueryClient();
  const [exportando, setExportando] = useState<"pdf" | "xlsx" | "todas" | null>(null);
  const q = useQuery({ queryKey: ["viagens"], queryFn: listViagens, enabled: visualizar, refetchInterval: 60_000 });
  const [f, setF] = useState({ q: "", de: "", ate: "", modal: "", status: "", origem: "", base: "", situacao: "" });
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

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
      if (f.base && !(r.base ?? "").toLowerCase().includes(f.base.toLowerCase())) return false;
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

  async function exportar(formato: "pdf" | "xlsx" | "todas") {
    setExportando(formato);
    try {
      const { exportarViagens } = await import("@/lib/viagens-export");
      if (formato === "todas") await exportarViagens(await listViagens(), "xlsx", "viagens-completo");
      else await exportarViagens(rows, formato);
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

  const situacoes = [
    { valor: "no_prazo", nome: "Iniciadas no prazo", cor: "border-emerald-300" },
    { valor: "atrasada", nome: "Atrasadas", cor: "border-red-300" },
    { valor: "finalizada", nome: "Finalizadas", cor: "border-blue-300" },
    { valor: "aguardando", nome: "Aguardando início", cor: "border-border" },
  ];
  const counts = STATUS_VIAGEM.map((s) => [s, (q.data ?? []).filter((r) => r.status_viagem === s).length] as const);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Viagens</h1>
        <div className="flex flex-wrap items-center gap-2">
          {admin && (["pdf", "xlsx"] as const).map((formato) => (
            <Button key={formato} type="button" variant="outline"
              disabled={rows.length === 0 || exportando !== null} onClick={() => exportar(formato)}>
              {exportando === formato ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
              {formato === "pdf" ? "Exportar PDF" : "Exportar Excel (.xlsx)"}
            </Button>
          ))}
          {admin && <Button type="button" variant="outline"
            disabled={!q.data || exportando !== null} onClick={() => exportar("todas")}>
            {exportando === "todas" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            Excel de todas as viagens
          </Button>}
          {cadastrar && <Button asChild><Link to="/viagens/nova"><Plus className="size-4" /> Nova viagem</Link></Button>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {situacoes.map((item) => {
          const count = (q.data ?? []).filter((viagem) => (!f.modal || viagem.modal === f.modal) && andamento(viagem, agora).situacao === item.valor).length;
          return <button key={item.valor} type="button" onClick={() => set("situacao", f.situacao === item.valor ? "" : item.valor)}
            className={`rounded-lg border bg-card p-3 text-left ${item.cor} ${f.situacao === item.valor ? "ring-2 ring-primary" : ""}`}
            aria-pressed={f.situacao === item.valor}>
            <p className="text-sm font-medium">{item.nome}</p>
            <p className="mt-1 text-2xl font-semibold">{count}</p>
          </button>;
        })}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {counts.map(([s, n]) => (
          <button key={s} type="button" onClick={() => set("status", f.status === s ? "" : s)}
            className="rounded-lg border bg-card p-3 text-left aria-pressed:border-primary" aria-pressed={f.status === s}>
            <StatusBadge value={s} />
            <p className="mt-1 text-2xl font-semibold">{n}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-2 rounded-lg border bg-card p-3 sm:grid-cols-3 lg:grid-cols-7">
        <div className="relative sm:col-span-3 lg:col-span-2">
          <Search className="absolute left-2.5 top-3 size-4 text-muted-foreground" aria-hidden />
          <Input aria-label="Buscar" placeholder="MC, MDF, motorista ou placa" className="pl-8" value={f.q} onChange={(e) => set("q", e.target.value)} />
        </div>
        <Input aria-label="Data inicial" type="date" value={f.de} onChange={(e) => set("de", e.target.value)} />
        <Input aria-label="Data final" type="date" value={f.ate} onChange={(e) => set("ate", e.target.value)} />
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
        <Input aria-label="Base" placeholder="Base" value={f.base} onChange={(e) => set("base", e.target.value)} />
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
        <div className="rounded-lg border border-dashed bg-card p-10 text-center text-muted-foreground">
          {q.data.length === 0 ? "Nenhuma viagem cadastrada ainda." : "Nenhuma viagem corresponde aos filtros."}
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className={`rounded-lg border bg-card p-3 ${andamento(r, agora).situacao === "atrasada" ? "border-red-300" : andamento(r, agora).finalizada ? "border-blue-300" : r.inicio_em ? "border-emerald-300" : ""}`}>
              <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                <Link to="/viagens/$id" params={{ id: r.id }} className="min-w-0 flex-1">
                  <div className="mb-2"><ModalBadge modal={r.modal} /></div>
                  <p className="font-mono font-semibold text-primary">MC {r.mc} <span className="font-sans text-xs font-normal text-muted-foreground">· {rotuloTipoMc(r.tipo_mc)} · {formatDateBR(r.data)}</span></p>
                  <p className="text-sm text-muted-foreground">MDF {r.mdf ?? "—"} · {formatPlaca(r.placa_cavalo)} / {formatPlaca(r.placa_carreta)}</p>
                  <p className="text-sm">{r.motorista_nome ?? "—"} <span className="font-mono text-xs text-muted-foreground">{r.motorista_cpf ?? "—"}</span></p>
                  <p className="font-mono text-xs text-muted-foreground">{r.modal} · {[r.via_uf, ...r.trecho].join(" → ")}{r.base ? ` · Base ${r.base}` : ""}</p>
                </Link>
                <div className="flex items-center gap-2">
                  <StatusBadge value={r.status_ciot} className="hidden sm:inline-flex" />
                  {atualizarStatus && r.status_viagem !== "Finalizado" ? <select aria-label={`Status da viagem MC ${r.mc}`} className={sel} value={r.status_viagem} onChange={(e) => changeStatus(r, e.target.value as Viagem["status_viagem"])}>
                    {STATUS_VIAGEM.map((s) => <option key={s}>{s}</option>)}
                  </select> : <StatusBadge value={r.status_viagem} />}
                </div>
              </div>
              <div className="mt-3"><AndamentoViagem viagem={r} agora={agora} compacto /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
