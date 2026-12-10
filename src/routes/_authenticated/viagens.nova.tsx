import { usePermissao } from "@/lib/acesso-client";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import { ViagemFormView } from "@/components/ViagemFormView";
import { createViagem } from "@/lib/viagens-api";
import { emptyViagem } from "@/lib/viagens";

export const Route = createFileRoute("/_authenticated/viagens/nova")({
  head: () => ({ meta: [{ title: "Nova viagem · Controle de Viagens" }, { name: "robots", content: "noindex" }] }),
  component: NovaViagem,
});

function NovaViagem() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const cadastrar = usePermissao("cadastrar");
  const podeDefinirAndamento = usePermissao("atualizar_status");
  if (!cadastrar) return <p>Você não tem permissão para cadastrar viagens. <Link className="underline" to="/viagens">Voltar ao painel</Link></p>;
  return (
    <div>
      <Link to="/viagens" className="mb-2 inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Viagens
      </Link>
      <h1 className="mb-4 text-xl font-semibold">Nova viagem</h1>
      <ViagemFormView
        initial={emptyViagem()}
        somenteCadastro={!podeDefinirAndamento}
        submitLabel="Salvar viagem"
        onCancel={() => navigate({ to: "/viagens" })}
        onSubmit={async (v) => {
          await createViagem(v);
          await qc.invalidateQueries({ queryKey: ["viagens"] });
          toast.success("Viagem cadastrada.");
          await navigate({ to: "/viagens", replace: true, resetScroll: true });
        }}
      />
    </div>
  );
}
