import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listarCadastrosBase, consultarCadastroBase } from "@/lib/cadastros-base-client";
import { usePapel, usePermissao } from "@/lib/acesso-client";
import type { ViagemForm } from "@/lib/viagens";
export function ParticipantesViagem({
  onApply,
  busy = false,
  edicao = false,
}: {
  onApply: (p: Partial<ViagemForm>) => void;
  busy?: boolean;
  edicao?: boolean;
}) {
  const visualizar = usePermissao("visualizar"),
    admin = usePapel() === "admin";
  const q = useQuery({
    queryKey: ["cadastros-base"],
    queryFn: listarCadastrosBase,
    enabled: visualizar,
    staleTime: 0,
  });
  const [erro, setErro] = useState(""),
    [carregando, setCarregando] = useState(false);
  async function selecionar(id: string) {
    if (!id) return;
    setErro("");
    setCarregando(true);
    try {
      const c = await consultarCadastroBase(id);
      if (!c) throw new Error("Cadastro não encontrado. Atualize a lista.");
      if (c.dados.tipo === "motorista")
        onApply({
          motorista_cadastro_id: c.id,
          motorista_nome: c.dados.nome,
          motorista_tipo: c.dados.vinculo,
          motorista_cpf: admin ? c.dados.cpf : "",
        });
      else
        onApply({
          veiculo_cadastro_id: c.id,
          placa_cavalo: c.dados.cavalo,
          placa_carreta: c.dados.carreta,
        });
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setCarregando(false);
    }
  }
  if (!visualizar)
    return (
      <p className="text-sm text-muted-foreground">
        Preencha os dados abaixo. Os cadastros válidos serão salvos ao avançar; consultar os
        cadastros existentes exige permissão de visualização.
      </p>
    );
  return (
    <section
      className="space-y-3 rounded-xl border border-primary/30 bg-card p-4"
      aria-label="Selecionar motorista e veículo"
    >
      <h2 className="font-semibold">Banco de motoristas e veículos</h2>
      <p className="text-xs text-muted-foreground">
        Selecione um cadastro ou preencha os campos abaixo. Ao avançar, motorista com CPF e conjunto
        com placa válida ficam salvos para novas viagens, mesmo se esta viagem não for concluída.
        Correções administrativas atualizam os dados para futuras seleções; as viagens anteriores
        mantêm seus dados.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {(["motorista", "veiculo"] as const)
          .filter((t) => t !== "motorista" || !edicao || admin)
          .map((tipo) => (
            <label key={tipo} className="text-sm">
              {tipo === "motorista" ? "Motorista cadastrado" : "Veículo cadastrado"}
              <select
                className="mt-1 h-10 w-full min-w-0 rounded border bg-card px-2 text-sm"
                value=""
                disabled={busy || carregando || q.isPending}
                onChange={(e) => void selecionar(e.target.value)}
              >
                <option value="">Selecionar ou preencher novo</option>
                {q.data
                  ?.filter((c) => c.tipo === tipo)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.dados.tipo === "motorista"
                        ? `${c.dados.nome} · ${c.dados.cpf}`
                        : `${c.dados.cavalo} / ${c.dados.carreta || "Sem carreta"}`}
                    </option>
                  ))}
              </select>
            </label>
          ))}
      </div>
      {(erro || q.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {erro || q.error?.message}
        </p>
      )}
      <button
        type="button"
        className="text-xs text-primary underline"
        disabled={busy || carregando || q.isFetching}
        onClick={() => void q.refetch()}
      >
        Atualizar cadastros
      </button>
    </section>
  );
}
