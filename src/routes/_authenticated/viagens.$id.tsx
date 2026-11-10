import { usePapel } from "@/lib/acesso-client";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ChevronLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ViagemFormView } from "@/components/ViagemFormView";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { getViagem, updateViagem, viagemToForm } from "@/lib/viagens-api";

export const Route = createFileRoute("/_authenticated/viagens/$id")({
  head: () => ({ meta: [{ title: "Editar viagem · Controle de Viagens" }, { name: "robots", content: "noindex" }] }),
  component: EditarViagem,
});

function EditarViagem() {
  const admin = usePapel() === "admin";
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["viagens", id, admin], queryFn: () => getViagem(id) });

  const back = (
    <Link to="/viagens" className="mb-2 inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
      <ChevronLeft className="size-4" /> Viagens
    </Link>
  );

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

  return (
    <div>
      {back}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">MC <span className="font-mono">{q.data.mc}</span></h1>
        <StatusBadge value={q.data.status_viagem} />
      </div>
      <ViagemFormView
        key={q.data.updated_at}
        readOnly={!admin}
        initial={viagemToForm(q.data)}
        submitLabel="Salvar alterações"
        onCancel={() => navigate({ to: "/viagens" })}
        onSubmit={async (v) => {
          await updateViagem(id, v);
          await qc.invalidateQueries({ queryKey: ["viagens"] });
          toast.success("Alterações salvas.");
        }}
      />
    </div>
  );
}
