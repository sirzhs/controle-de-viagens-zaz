import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  criarCompartilhamento,
  getCompartilhamento,
  revogarCompartilhamento,
} from "@/lib/viagens-api";

export function CompartilharViagem({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState("");
  const qc = useQueryClient();
  const queryKey = ["compartilhamento", id];
  const status = useQuery({
    queryKey,
    queryFn: () => getCompartilhamento(id),
    enabled: open,
    gcTime: 0,
  });
  const alteracao = useMutation({
    mutationFn: async (acao: "gerar" | "revogar") => {
      if (acao === "gerar") return criarCompartilhamento(id);
      await revogarCompartilhamento(id);
      return null;
    },
    onMutate: async () => {
      await qc.cancelQueries({ queryKey });
    },
    onSuccess: (result) => {
      setLink(result ? new URL(`/compartilhar#${result.token}`, window.location.origin).href : "");
      qc.setQueryData(queryKey, result ? { expiresAt: result.expiresAt } : null);
      if (!result) toast.success("Link revogado.");
    },
  });

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copiado.");
    } catch {
      toast.error("Selecione e copie o endereço no campo.");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (alteracao.isPending) return;
        setOpen(next);
        if (!next) {
          setLink("");
          alteracao.reset();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="ml-auto">
          <Share2 aria-hidden="true" /> Compartilhar viagem
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Compartilhar viagem</DialogTitle>
          <DialogDescription>
            Quem receber o link pode consultar o MC, a data, o trecho e o status desta viagem por
            até sete dias.
          </DialogDescription>
        </DialogHeader>
        {status.isPending && (
          <p role="status" className="text-sm">
            Verificando link…
          </p>
        )}
        {status.isError && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {status.error.message}
            </p>
            <Button type="button" variant="outline" onClick={() => status.refetch()}>
              Tentar novamente
            </Button>
          </div>
        )}
        {status.isSuccess && status.data && (
          <p className="text-sm text-muted-foreground">
            Válido até {new Date(status.data.expiresAt).toLocaleString("pt-BR")}. Gerar outro link
            invalida o atual.
          </p>
        )}
        {link && (
          <div className="flex flex-wrap gap-2">
            <Input
              aria-label="Link de consulta"
              className="min-w-0 flex-1"
              value={link}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={copiar}
              disabled={alteracao.isPending}
            >
              Copiar link
            </Button>
          </div>
        )}
        {alteracao.isError && (
          <p role="alert" className="text-sm text-destructive">
            {alteracao.error.message}
          </p>
        )}
        {status.isSuccess && (
          <DialogFooter>
            {status.data && (
              <Button
                type="button"
                variant="destructive"
                disabled={alteracao.isPending}
                onClick={() => alteracao.mutate("revogar")}
              >
                Revogar link
              </Button>
            )}
            <Button
              type="button"
              disabled={alteracao.isPending}
              onClick={() => alteracao.mutate("gerar")}
            >
              {status.data ? "Gerar novo link" : "Gerar link"}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
