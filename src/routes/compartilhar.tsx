import { createFileRoute, useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AndamentoViagem, ModalBadge } from "@/components/AndamentoViagem";
import { useAgora } from "@/hooks/use-agora";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { formatDateBR } from "@/lib/viagens";
import { getViagemCompartilhada } from "@/lib/viagens-api";

export const Route = createFileRoute("/compartilhar")({
  head: () => ({
    meta: [
      { title: "Consulta de viagem · Controle de Viagens ZAZ" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ConsultaCompartilhada,
});

function ConsultaCompartilhada() {
  const agora = useAgora();
  const token = useLocation({ select: (location) => location.hash });
  const valido = /^[a-f0-9]{64}$/.test(token);
  const consulta = useQuery({
    queryKey: ["viagem-compartilhada", token],
    queryFn: ({ signal }) => getViagemCompartilhada(token, signal),
    enabled: valido,
    gcTime: 0,
    refetchInterval: 60_000,
    retry: false,
  });
  const viagem = consulta.data;

  return (
    <main className="mx-auto w-full max-w-lg px-4 py-12 sm:py-20">
      <section className="space-y-5 rounded-lg border bg-card p-6 text-card-foreground sm:p-8">
        <p className="text-sm font-medium text-muted-foreground">Controle de Viagens ZAZ</p>
        <h1 className="text-xl font-semibold">Consulta de viagem</h1>
        {!valido || (consulta.isSuccess && !viagem) ? (
          <p>Link inválido, expirado ou revogado. Solicite um novo link à administração.</p>
        ) : consulta.isError ? (
          <div className="space-y-2">
            <p role="alert">{consulta.error.message}</p>
            <Button type="button" variant="outline" onClick={() => consulta.refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : viagem ? (
          <div className="space-y-4">
          {viagem.modal && <ModalBadge modal={viagem.modal} />}
          {(viagem.inicio_em || viagem.prazo_dias) && <AndamentoViagem viagem={viagem} agora={agora} />}
          <dl className="grid grid-cols-[auto_1fr] items-start gap-x-6 gap-y-4 text-sm">
            <dt className="text-muted-foreground">MC</dt>
            <dd className="break-all font-mono">{viagem.mc}</dd>
            <dt className="text-muted-foreground">Data</dt>
            <dd>{formatDateBR(viagem.data)}</dd>
            <dt className="text-muted-foreground">Trecho</dt>
            <dd>{[viagem.via_uf, ...viagem.trecho].filter(Boolean).join(" → ") || "—"}</dd>
            <dt className="text-muted-foreground">Status</dt>
            <dd>
              <StatusBadge value={viagem.status_viagem} />
            </dd>
          </dl>
          </div>
        ) : (
          <p role="status">Carregando viagem…</p>
        )}
      </section>
    </main>
  );
}
