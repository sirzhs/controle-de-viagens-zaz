import { RastreioAereo } from "@/components/RastreioAereo";
import { OcorrenciasViagem } from "@/components/OcorrenciasViagem";
import { HistoricoAlteracoes } from "@/components/HistoricoAlteracoes";
import { OperacaoViagem } from "@/components/OperacaoViagem";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Loader2 } from "lucide-react";
import { AcompanhamentoViagem } from "@/components/AcompanhamentoViagem";
import { EtapasViagem } from "@/components/EtapasViagem";
import { ModalBadge } from "@/components/AndamentoViagem";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { usePapel, usePermissao } from "@/lib/acesso-client";
import { getViagem } from "@/lib/viagens-api";
import { formatPlaca } from "@/lib/viagens";

export function DetalhesViagemPainel({ id, onClose }: { id: string | null; onClose: () => void }) {
  const admin = usePapel() === "admin";
  const visualizar = usePermissao("visualizar");
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["viagens", id, admin], queryFn: () => getViagem(id!), enabled: !!id && visualizar,
  });
  const viagem = q.data;
  return <Sheet open={!!id && visualizar} onOpenChange={(open) => { if (!open) onClose(); }}>
    <SheetContent className="w-full overflow-y-auto bg-background p-4 sm:max-w-2xl sm:p-6">
      <SheetHeader className="mb-5 pr-8">
        <SheetTitle>{viagem ? `MC ${viagem.mc}` : "Detalhes da viagem"}</SheetTitle>
        <SheetDescription>Dados da rota, etapas e acompanhamento.</SheetDescription>
      </SheetHeader>
      {q.isPending ? <p role="status" className="flex items-center gap-2 py-8 text-sm"><Loader2 className="size-4 animate-spin" /> Carregando viagem…</p>
        : q.isError ? <div role="alert" className="space-y-3"><p>{q.error.message}</p><Button variant="outline" onClick={() => void q.refetch()}>Tentar novamente</Button></div>
        : !viagem ? <p>Viagem não encontrada.</p> : <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2"><StatusBadge value={viagem.status_viagem} /><ModalBadge modal={viagem.modal} />
            <Button asChild variant="outline" className="sm:ml-auto"><Link to="/viagens/$id" params={{ id: viagem.id }}>Abrir página completa <ArrowUpRight aria-hidden="true" /></Link></Button>
          </div>
          <dl className="grid grid-cols-2 gap-4 rounded-xl border bg-card p-4 text-sm">
            <div className="col-span-2"><dt className="text-xs text-muted-foreground">Rota</dt><dd className="mt-1 font-semibold">{[viagem.via_uf, ...viagem.trecho].join(" → ")}</dd></div>
            {[
              ["MDF", viagem.mdf], ["Base", viagem.base], ["Motorista", viagem.motorista_nome],
              ["CPF", viagem.motorista_cpf], ["Cavalo", formatPlaca(viagem.placa_cavalo)],
              ["Carreta", formatPlaca(viagem.placa_carreta)], ["Contrato", viagem.contrato],
              ["CIOT", viagem.ciot], ["Situação CIOT", viagem.status_ciot],
              ["Balsa / Empurrador", viagem.balsa_empurrador], ["Capitão", viagem.capitao_nome],
              ["Porto", viagem.porto],
            ].map(([nome, valor]) => <div key={nome} className="min-w-0"><dt className="text-xs text-muted-foreground">{nome}</dt><dd className="mt-1 break-words font-medium">{valor || "—"}</dd></div>)}
          </dl>
          {(viagem.modal === "Aéreo" || !!viagem.awb) && <RastreioAereo compacto awb={viagem.awb} />}
          <OcorrenciasViagem viagem={viagem} />
          <HistoricoAlteracoes viagem={viagem} />
          <OperacaoViagem viagem={viagem} />
          <EtapasViagem viagem={viagem} />
          <AcompanhamentoViagem key={viagem.updated_at} viagem={viagem} onSaved={async () => {
            await qc.invalidateQueries({ queryKey: ["viagens"] });
          }} />
        </div>}
    </SheetContent>
  </Sheet>;
}
