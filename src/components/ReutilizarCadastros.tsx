import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getCadastros, getViagem } from "@/lib/viagens-api";
import { usePapel, usePermissao } from "@/lib/acesso-client";
import {
  TIPOS_CADASTRO,
  dadosDoCadastro,
  type TipoCadastro,
  type CadastroReutilizavel,
} from "@/lib/cadastros";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ViagemForm } from "@/lib/viagens";
const rotulos = {
  motoristas: "Motoristas",
  veiculos: "Veículos",
  balsas: "Balsas / Empurradores",
  portos: "Portos",
};
export function ReutilizarCadastros({
  onApply,
  permitirMotorista = true,
  tipos,
}: {
  onApply: (dados: Partial<ViagemForm>) => void;
  permitirMotorista?: boolean;
  tipos?: TipoCadastro[];
}) {
  const admin = usePapel() === "admin",
    visualizar = usePermissao("visualizar");
  const [aberto, setAberto] = useState(false),
    [tipo, setTipo] = useState<TipoCadastro>(tipos?.[0] ?? (permitirMotorista ? "motoristas" : "veiculos")),
    [busca, setBusca] = useState(""),
    [id, setId] = useState(""),
    [erro, setErro] = useState(""),
    [busy, setBusy] = useState(false),
    [aplicado, setAplicado] = useState("");
  const q = useQuery({
    queryKey: ["cadastros"],
    queryFn: getCadastros,
    enabled: visualizar && aberto,
    staleTime: 60_000,
  });
  const itens = q.data?.[tipo] ?? [];
  const selecionado = itens.find((i) => i.id === id);
  const filtrados = useMemo(
    () =>
      itens
        .filter((i) =>
          [i.nome, i.base, i.origem_mc, ...Object.values(i.dados)]
            .join(" ")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .includes(
              busca
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .toLowerCase(),
            ),
        )
        .slice(0, 100),
    [itens, busca],
  );
  async function aplicar(item: CadastroReutilizavel) {
    if (busy) return;
    setBusy(true);
    setErro("");
    try {
      const original = tipo === "motoristas" && admin ? await getViagem(item.id) : undefined;
      if (tipo === "motoristas" && admin && !original)
        throw new Error("Viagem de origem não encontrada. Atualize as sugestões.");
      onApply(dadosDoCadastro(tipo, item, original));
      setAplicado(`${rotulos[tipo]}: ${item.nome}. Confira os campos antes de salvar a viagem.`);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!visualizar) return null;
  return (
    <section
      className="space-y-3 rounded-xl border border-primary/30 bg-card p-4 sm:p-5"
      aria-label="Reaproveitar cadastros"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Preencher com dados já utilizados</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Motoristas, veículos, balsas e portos das viagens cadastradas. Nada é salvo ao aplicar
            uma sugestão.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          aria-expanded={aberto}
          disabled={busy}
          onClick={() => setAberto(!aberto)}
        >
          {aberto ? "Fechar sugestões" : "Buscar cadastro"}
        </Button>
      </div>
      {aberto && (
        <div className="space-y-3 border-t pt-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Tipo de cadastro
              <select
                className="mt-1 h-10 w-full rounded border bg-card px-2"
                value={tipo}
                disabled={busy}
                onChange={(e) => {
                  setTipo(e.target.value as TipoCadastro);
                  setId("");
                  setErro("");
                  setAplicado("");
                  setBusca("");
                }}
              >
                {TIPOS_CADASTRO.filter((t) => (!tipos || tipos.includes(t)) && (t !== "motoristas" || permitirMotorista)).map((t) => (
                  <option key={t} value={t}>
                    {rotulos[t]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Pesquisar cadastro
              <Input
                value={busca}
                maxLength={150}
                disabled={busy}
                onChange={(e) => {
                  setBusca(e.target.value);
                  setId("");
                  setAplicado("");
                }}
                placeholder="Nome, placa, base ou MC de origem"
              />
            </label>
          </div>
          {q.isPending ? (
            <p role="status" className="text-sm">
              Carregando sugestões…
            </p>
          ) : q.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {q.error.message}
            </p>
          ) : (
            <>
              <label className="block text-sm">
                Cadastro encontrado
                <select
                  className="mt-1 h-10 w-full min-w-0 rounded border bg-card px-2 text-sm"
                  disabled={busy}
                  value={id}
                  onChange={(e) => {
                    setId(e.target.value);
                    setErro("");
                    setAplicado("");
                  }}
                >
                  <option value="">Selecione uma opção</option>
                  {filtrados.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.nome}
                      {tipo === "motoristas"
                        ? ` · ${i.dados.motorista_cpf || "CPF não informado"}`
                        : tipo === "balsas"
                          ? ` · ${i.dados.capitao_nome || "Capitão não informado"}`
                          : ""}{" "}
                      · MC {i.origem_mc}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-xs text-muted-foreground">
                {filtrados.length} sugestões exibidas de {itens.length}. São consideradas até 500
                opções recentes por categoria; refine a pesquisa.
              </p>
            </>
          )}
          {selecionado && (
            <div className="space-y-2 rounded-lg bg-muted/50 p-3">
              <p className="break-words text-sm font-medium">{selecionado.nome}</p>
              <p className="text-xs text-muted-foreground">
                Origem: MC {selecionado.origem_mc} · {selecionado.base || "Base não informada"}
              </p>
              <p className="text-xs text-muted-foreground">
                {tipo === "motoristas"
                  ? admin
                    ? "Aplicará nome, tipo e CPF da viagem de origem. Confira se é o motorista correto."
                    : "Aplicará nome e tipo. O CPF ficará vazio e deverá ser informado manualmente, quando necessário."
                  : tipo === "veiculos"
                    ? "Aplicará o cavalo e a carreta desta combinação; uma placa não informada ficará vazia."
                    : tipo === "balsas"
                      ? `Aplicará balsa e capitão (${selecionado.dados.capitao_nome || "não informado"}). O porto não será alterado.`
                      : "Aplicará somente o porto selecionado."}
              </p>
              <Button type="button" disabled={busy} onClick={() => void aplicar(selecionado)}>
                {busy ? "Consultando…" : "Aplicar dados ao formulário"}
              </Button>
            </div>
          )}
          {!permitirMotorista && (
            <p className="text-xs text-muted-foreground">
              A seleção de outro motorista na edição é reservada à administração.
            </p>
          )}
          {erro && (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          )}
          {aplicado && (
            <p role="status" className="text-sm text-primary">
              {aplicado}
            </p>
          )}
          <Button
            type="button"
            variant="ghost"
            disabled={busy || q.isFetching}
            onClick={() => {
              setId("");
              setErro("");
              setAplicado("");
              void q.refetch();
            }}
          >
            Atualizar sugestões
          </Button>
        </div>
      )}
    </section>
  );
}
