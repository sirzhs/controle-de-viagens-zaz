import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AndamentoViagem, ModalBadge } from "@/components/AndamentoViagem";
import { usePermissao, usePapel } from "@/lib/acesso-client";
import { andamento, dataValida, diaDaViagem, diferencaDias, somarDias, type EventoViagem } from "@/lib/acompanhamento";
import { fusoViagem, hojeNoFuso } from "@/lib/fusos";
import { formatDateBR, STATUS_VIAGEM } from "@/lib/viagens";
import { atualizarAndamento, type AtualizacaoAndamento, type Viagem } from "@/lib/viagens-api";
import { useAgora } from "@/hooks/use-agora";

export function AcompanhamentoViagem({ viagem, onSaved }: { viagem: Viagem; onSaved: () => Promise<void> }) {
  const agora = useAgora();
  const admin = usePapel() === "admin";
  const podeAtualizar = usePermissao("atualizar_status");
  const qc = useQueryClient();
  const fuso = fusoViagem(viagem);
  const hoje = hojeNoFuso(fuso, agora);
  const info = andamento(viagem, agora);
  const dataSugerida = dataValida(viagem.data) && viagem.data <= hoje ? viagem.data : hoje;
  const [inicio, setInicio] = useState("");
  const [inicioCorrigido, setInicioCorrigido] = useState(viagem.inicio_em ?? "");
  const [motivoCorrecao, setMotivoCorrecao] = useState("");
  const [prazo, setPrazo] = useState(String(viagem.prazo_dias ?? ""));
  const [status, setStatus] = useState(viagem.status_viagem);
  const [observacao, setObservacao] = useState("");
  const [pagina, setPagina] = useState(() =>
    viagem.inicio_em
      ? Math.floor(Math.max(0, diferencaDias(viagem.inicio_em, viagem.conclusao_em ?? hoje)) / 14)
      : 0,
  );
  const atualizacao = useMutation({
    mutationFn: (input: Omit<AtualizacaoAndamento, "operacao_id">) =>
      atualizarAndamento(viagem.id, { ...input, operacao_id: crypto.randomUUID() }),
    onSuccess: async () => {
      setObservacao("");
      await onSaved();
      toast.success("Acompanhamento atualizado.");
    },
    onError: (error) => {
      toast.error(error.message);
      void qc.invalidateQueries({ queryKey: ["viagens"] });
    },
  });
  function registrar(event: FormEvent) {
    event.preventDefault();
    atualizacao.mutate({ acao: "atualizar", status_viagem: status, observacao });
  }
  const fim = viagem.conclusao_em ?? hoje;
  const diasDecorridos = viagem.inicio_em
    ? Math.max(1, diferencaDias(viagem.inicio_em, fim) + 1)
    : 0;
  const totalDias = viagem.inicio_em
    ? info.finalizada
      ? diasDecorridos
      : Math.max(diasDecorridos, viagem.prazo_dias ?? 0)
    : 0;
  const primeiro = Math.min(pagina * 14, Math.max(0, totalDias - 1));
  const ultimo = Math.min(totalDias, primeiro + 14);
  const dias = viagem.inicio_em
    ? Array.from({ length: ultimo - primeiro }, (_, index) =>
        somarDias(viagem.inicio_em!, primeiro + index),
      )
    : [];

  const formatarRegistro = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: fuso });
  const cadastro = new Date(viagem.created_at);
  const atrasoNoCadastro = viagem.inicio_em
    ? diferencaDias(viagem.inicio_em, hojeNoFuso(fuso, cadastro))
    : 0;
  const eventos = viagem.acompanhamento ?? [];
  const complementares = eventos.filter((event) =>
    event.tipo === "correcao_inicio" || !viagem.inicio_em ||
    event.dia < viagem.inicio_em || (viagem.conclusao_em && event.dia > viagem.conclusao_em),
  );

  function textoEvento(event: EventoViagem) {
    switch (event.tipo) {
      case "prazo": return `Prazo ajustado para ${event.prazo_dias} dias.`;
      case "inicio": return `Início lançado em ${formatarRegistro.format(new Date(event.registrado_em))}.`;
      case "reabertura": return "Viagem reaberta.";
      case "correcao_inicio":
        return `Início corrigido de ${formatDateBR(event.inicio_anterior)} para ${formatDateBR(event.inicio_corrigido)} em ${formatarRegistro.format(new Date(event.registrado_em))}.`;
      default: return event.status;
    }
  }

  return (
    <section className="mb-5 space-y-4 rounded-lg border bg-card p-4 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Acompanhamento da viagem</h2>
        <ModalBadge modal={viagem.modal} />
      </header>
      <AndamentoViagem viagem={viagem} agora={agora} />
      <p className="text-xs text-muted-foreground">
        Dias corridos · Vencimento no fim do dia previsto.
      </p>
      <div className="space-y-1 rounded-md border bg-muted/30 px-3 py-2 text-sm">
        <p><strong>Cadastrada no sistema em</strong> {formatarRegistro.format(cadastro)}</p>
        {atrasoNoCadastro > 0 && (
          <p>Lançada {atrasoNoCadastro} {atrasoNoCadastro === 1 ? "dia" : "dias"} após a saída.</p>
        )}
      </div>

      {admin && viagem.inicio_em && (
        <details className="rounded-md border p-3">
          <summary className="cursor-pointer text-sm font-semibold">Corrigir data de início</summary>
          <form className="mt-3 space-y-2" onSubmit={(event) => {
            event.preventDefault();
            atualizacao.mutate({ acao: "corrigir_inicio", data_inicio: inicioCorrigido, observacao: motivoCorrecao });
          }}>
            <label className="block text-sm">
              Data real da saída
              <Input className="mt-1 w-44" type="date" required max={viagem.conclusao_em ?? hoje}
                value={inicioCorrigido} onChange={(event) => setInicioCorrigido(event.target.value)} />
            </label>
            <label className="block text-sm">
              Motivo da correção
              <Textarea className="mt-1" required maxLength={500} value={motivoCorrecao}
                onChange={(event) => setMotivoCorrecao(event.target.value)} />
            </label>
            <Button type="submit" variant="outline" disabled={atualizacao.isPending || !motivoCorrecao.trim() || inicioCorrigido === viagem.inicio_em}>
              Salvar correção
            </Button>
          </form>
        </details>
      )}

      {admin && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            atualizacao.mutate({ acao: "prazo", prazo_dias: Number(prazo) });
          }}
        >
          <label className="text-sm">
            Prazo total em dias
            <Input
              className="mt-1 w-36"
              type="number"
              min={1}
              max={730}
              required
              step={1}
              value={prazo}
              onChange={(event) => setPrazo(event.target.value)}
            />
          </label>
          <Button type="submit" variant="outline" disabled={atualizacao.isPending}>
            Salvar prazo
          </Button>
        </form>
      )}

      {podeAtualizar && !viagem.inicio_em && !info.finalizada && (
        <div className="flex flex-wrap items-end gap-2">
          {admin && (
            <label className="text-sm">
              Data do início
              <Input
                type="date"
                className="mt-1"
                required
                max={hoje}
                value={inicio || dataSugerida}
                onChange={(event) => setInicio(event.target.value)}
              />
            </label>
          )}
          <Button
            type="button"
            className="bg-emerald-700 text-white hover:bg-emerald-800"
            disabled={atualizacao.isPending || !viagem.prazo_dias}
            onClick={() =>
              atualizacao.mutate({
                acao: "iniciar",
                ...(admin ? { data_inicio: inicio || dataSugerida } : {}),
              })
            }
          >
            Iniciar viagem
          </Button>
          {!viagem.prazo_dias && (
            <p className="text-xs text-muted-foreground">Defina o prazo antes de iniciar.</p>
          )}
        </div>
      )}

      {podeAtualizar && (
        <form onSubmit={registrar} className="space-y-2">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">
              Status de hoje
              <select
                className="mt-1 block h-10 rounded-md border bg-background px-3"
                value={status}
                disabled={info.finalizada || atualizacao.isPending}
                onChange={(event) => setStatus(event.target.value as Viagem["status_viagem"])}
              >
                {STATUS_VIAGEM.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            {!info.finalizada && (
              <Button
                type="button"
                variant="outline"
                disabled={atualizacao.isPending}
                onClick={() =>
                  atualizacao.mutate({ acao: "atualizar", status_viagem: "Finalizado", observacao })
                }
              >
                Concluir viagem
              </Button>
            )}
          </div>
          <label className="block text-sm">
            Observação do dia
            <Textarea
              className="mt-1"
              value={observacao}
              maxLength={500}
              placeholder="Informe o andamento, a localização ou uma ocorrência da viagem."
              onChange={(event) => setObservacao(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={
                atualizacao.isPending || (!observacao.trim() && status === viagem.status_viagem)
              }
            >
              Registrar atualização
            </Button>
            {admin && info.finalizada && (
              <Button
                type="button"
                variant="outline"
                disabled={atualizacao.isPending || !observacao.trim()}
                onClick={() => atualizacao.mutate({ acao: "reabrir", observacao })}
              >
                Reabrir viagem com o motivo informado
              </Button>
            )}
          </div>
        </form>
      )}

      {complementares.length > 0 && (
        <div className="space-y-2 text-sm">
          <h3 className="font-semibold">Registros complementares</h3>
          {complementares.map((event) => (
            <p key={event.id} className="break-words rounded-md border p-2">
              {event.tipo !== "correcao_inicio" && `${formatDateBR(event.dia)} · `}
              {textoEvento(event)}
              {event.observacao && ` — ${event.observacao}`}
            </p>
          ))}
        </div>
      )}

      {viagem.inicio_em && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">Dia a dia</h3>
          <ol className="grid gap-2 sm:grid-cols-2">
            {dias.map((dia, index) => {
              const futuro = dia > hoje && !info.finalizada;
              const registros = eventos.filter((event) => event.tipo !== "correcao_inicio" && event.dia === dia);
              const prazoDoDia = eventos
                .filter((event) => event.tipo !== "correcao_inicio" && event.dia <= dia)
                .at(-1)?.prazo_dias;
              const prazoNesteDia = prazoDoDia
                ? somarDias(viagem.inicio_em!, prazoDoDia - 1)
                : null;
              const atraso = prazoNesteDia && dia > prazoNesteDia;
              return (
                <li
                  key={dia}
                  className={`rounded-md border p-3 text-sm ${atraso ? "border-red-300" : ""}`}
                >
                  <p className="font-semibold">
                    Dia {primeiro + index + 1} · {formatDateBR(dia)}
                  </p>
                  <p>
                    {futuro ? "Previsto" : diaDaViagem(viagem, dia)}
                    {!futuro && atraso ? " · Fora do prazo" : ""}
                    {dia === hoje ? " · Hoje" : ""}
                  </p>
                  {registros.length === 0 ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {futuro ? "Aguardando este dia da viagem." : "Sem atualização neste dia."}
                    </p>
                  ) : (
                    registros.map((event) => (
                      <p key={event.id} className="mt-1 break-words text-xs text-muted-foreground">
                        {textoEvento(event)}
                        {event.observacao && ` — ${event.observacao}`}
                      </p>
                    ))
                  )}
                </li>
              );
            })}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={primeiro === 0}
              onClick={() => setPagina((value) => value - 1)}
            >
              Dias anteriores
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={ultimo >= totalDias}
              onClick={() => setPagina((value) => value + 1)}
            >
              Dias seguintes
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
