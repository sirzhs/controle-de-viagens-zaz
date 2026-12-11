import { RastreioAereo } from "@/components/RastreioAereo";
import { OcorrenciasViagem } from "@/components/OcorrenciasViagem";
import { HistoricoAlteracoes } from "@/components/HistoricoAlteracoes";
import { OperacaoViagem } from "@/components/OperacaoViagem";
import { useState } from "react";
import { usePapel, usePermissao } from "@/lib/acesso-client";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ChevronLeft, Loader2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EtapasViagem } from "@/components/EtapasViagem";
import { AcompanhamentoViagem } from "@/components/AcompanhamentoViagem";
import { ViagemFormView } from "@/components/ViagemFormView";
import { CompartilharViagem } from "@/components/CompartilharViagem";
import { StatusBadge } from "@/components/StatusBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { deleteViagem, getViagem, updateViagem, viagemToForm, type Viagem } from "@/lib/viagens-api";

import { temDoisDocumentos } from "@/lib/viagens";

export const Route = createFileRoute("/_authenticated/viagens/$id")({
  head: () => ({ meta: [{ title: "Acompanhamento · Controle de Viagens" }, { name: "robots", content: "noindex" }] }),
  component: DetalheViagem,
});

function DetalheViagem() {
  const admin = usePapel() === "admin";
  const visualizar = usePermissao("visualizar");
  const podeEditar = usePermissao("editar_rota");
  const [edicao, setEdicao] = useState<Viagem | null>(null);
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["viagens", id, admin], queryFn: () => getViagem(id), enabled: visualizar });
  const exclusao = useMutation({
    mutationFn: () => deleteViagem(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["viagens"], exact: true });
      await navigate({ to: "/viagens", replace: true });
      qc.removeQueries({ queryKey: ["viagens", id] });
      toast.success("Viagem excluída.");
    },
  });

  async function voltarInicio() {
    await qc.invalidateQueries({ queryKey: ["viagens"] });
    await navigate({ to: "/viagens", replace: true, resetScroll: true });
  }

  const back = (
    <Link to="/viagens" className="mb-2 inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
      <ChevronLeft className="size-4" /> Viagens
    </Link>
  );

  if (!visualizar) return <div>{back}<p>Você não tem permissão para visualizar viagens.</p></div>;
  if (q.isPending)
    return <div>{back}<div className="flex items-center gap-2 py-16 text-muted-foreground"><Loader2 className="size-5 animate-spin" /> Carregando viagem…</div></div>;
  if (q.isError || !q.data)
    return (
      <div>{back}
        <div className="rounded-lg border bg-card p-8 text-center">
          <AlertTriangle className="mx-auto size-8 text-destructive" />
          <p className="mt-2 font-medium">{q.isError ? "Erro ao carregar a viagem." : "Viagem não encontrada."}</p>
          <p className="text-sm text-muted-foreground">{q.isError ? (q.error as Error).message : "Ela pode ter sido removida ou pertencer a outro usuário."}</p>
          {q.isError && <Button className="mt-4" variant="outline" onClick={() => q.refetch()}>Tentar novamente</Button>}
        </div>
      </div>
    );

  if (podeEditar && edicao?.id === id) {
    const initial = viagemToForm(edicao);
    if (!admin) initial.motorista_cpf = undefined;
    return (
      <div>
        <Button type="button" variant="ghost" onClick={() => setEdicao(null)} className="mb-2">
          <ChevronLeft aria-hidden="true" /> Voltar ao acompanhamento
        </Button>
        <h1 className="mb-4 text-xl font-semibold">Editar rota · MC {edicao.mc}</h1>
        <ViagemFormView
          edicao
          key={edicao.id}
          somenteCadastro
          ocultarCpf={!admin}
          fusoBloqueado={!!edicao.inicio_em}
          initial={initial}
          submitLabel="Salvar alterações"
          onCancel={() => setEdicao(null)}
          onSubmit={async (v) => {
            await updateViagem(id, v, edicao.updated_at);
            await voltarInicio();
            toast.success("Alterações salvas.");
          }}
        />
      </div>
    );
  }

  return (
    <div>
      {back}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">{temDoisDocumentos(q.data.mc) ? "2 MC" : "MC"} <span className="font-mono">{q.data.mc}</span></h1>
        {temDoisDocumentos(q.data.mdf) && (
          <p className="break-all text-sm text-muted-foreground">2 MDF <span className="font-mono">{q.data.mdf}</span></p>
        )}
        <StatusBadge value={q.data.status_viagem} />
        {podeEditar && (
          <Button type="button" variant="outline" onClick={() => setEdicao(q.data)}>
            <Pencil aria-hidden="true" /> Editar rota
          </Button>
        )}
        {admin && <CompartilharViagem key={id} id={id} />}
        {admin && (
          <AlertDialog onOpenChange={(open) => { if (open) exclusao.reset(); }}>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="destructive">
                <Trash2 aria-hidden="true" /> Excluir viagem
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent onEscapeKeyDown={(event) => {
              if (exclusao.isPending) event.preventDefault();
            }}>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir viagem?</AlertDialogTitle>
                <AlertDialogDescription>
                  A viagem com MC {q.data.mc} será excluída permanentemente.
                </AlertDialogDescription>
              </AlertDialogHeader>
              {exclusao.isError && (
                <p role="alert" className="text-sm text-destructive">{exclusao.error.message}</p>
              )}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={exclusao.isPending}>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  className={buttonVariants({ variant: "destructive" })}
                  disabled={exclusao.isPending}
                  onClick={(event) => {
                    event.preventDefault();
                    exclusao.mutate();
                  }}
                >
                  {exclusao.isPending ? "Excluindo…" : "Confirmar exclusão"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
      <div className="mb-5 space-y-4">{(q.data.modal === "Aéreo" || !!q.data.awb) && <RastreioAereo compacto awb={q.data.awb} />}
      <OcorrenciasViagem viagem={q.data} /><HistoricoAlteracoes viagem={q.data} /><OperacaoViagem viagem={q.data} /><EtapasViagem viagem={q.data} /></div>
      <AcompanhamentoViagem key={q.data.updated_at} viagem={q.data} onSaved={voltarInicio} />

    </div>
  );
}
