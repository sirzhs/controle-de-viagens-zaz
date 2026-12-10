import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { usePapel, usePermissao } from "@/lib/acesso-client";
import { TIPOS_OCORRENCIA, type Ocorrencia } from "@/lib/ocorrencias";
import { fusoViagem, hojeNoFuso } from "@/lib/fusos";
import { useAgora } from "@/hooks/use-agora";
import { formatDateBR } from "@/lib/viagens";
import type { Viagem } from "@/lib/viagens-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Acao = { acao: "criar" | "resolver" | "reabrir"; id?: string; operacao_id: string };
export function OcorrenciasViagem({ viagem: v }: { viagem: Viagem }) {
  const admin = usePapel() === "admin",
    pode = usePermissao("atualizar_status");
  const qc = useQueryClient();
  const agora = useAgora();
  const [acao, setAcao] = useState<Acao | null>(null),
    [tipo, setTipo] = useState<(typeof TIPOS_OCORRENCIA)[number]>("Operacional"),
    [descricao, setDescricao] = useState(""),
    [responsavel, setResponsavel] = useState(""),
    [prazo, setPrazo] = useState(""),
    [texto, setTexto] = useState(""),
    [erro, setErro] = useState(""),
    [busy, setBusy] = useState(false);
  const [filtro, setFiltro] = useState("abertas");
  const ocorrencias = v.ocorrencias ?? [];
  const hoje = hojeNoFuso(fusoViagem(v), agora);
  const formato = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: fusoViagem(v) });
  const instante = (valor: string) => Number.isNaN(Date.parse(valor)) ? "—" : formato.format(new Date(valor));
  function abrir(acao: Acao["acao"], o?: Ocorrencia) {
    setAcao({ acao, operacao_id: crypto.randomUUID(), ...(o ? { id: o.id } : {}) });
    setTexto("");
    setErro("");
  }
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!acao || busy) return;
    setBusy(true);
    setErro("");
    try {
      const payload =
        acao.acao === "criar"
          ? { ...acao, tipo, descricao, responsavel, prazo }
          : acao.acao === "resolver"
            ? { ...acao, resolucao: texto }
            : { ...acao, motivo: texto };
      const r = await fetch(`/api/viagens/${encodeURIComponent(v.id)}/ocorrencias`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json.erro || "Não foi possível salvar.");
      setAcao(null);
      setDescricao("");
      setResponsavel("");
      setPrazo("");
      await qc.invalidateQueries({ queryKey: ["viagens"] });
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4 rounded-xl border bg-card p-4" aria-label="Ocorrências da viagem">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Ocorrências da viagem</h3>
          <p className="text-xs text-muted-foreground">
            {ocorrencias.filter((o) => !o.resolvida_em).length} abertas ·{" "}
            {ocorrencias.filter((o) => o.resolvida_em).length} resolvidas
          </p>
        </div>
        {pode && !acao && (
          <Button variant="outline" onClick={() => abrir("criar")}>
            Registrar ocorrência
          </Button>
        )}
      </div>
      {acao && (
        <form
          className="space-y-3 rounded-lg border bg-muted/40 p-3"
          onSubmit={(e) => void salvar(e)}
        >
          <h4 className="text-sm font-semibold">
            {acao.acao === "criar"
              ? "Nova ocorrência"
              : acao.acao === "resolver"
                ? "Resolver ocorrência"
                : "Reabrir ocorrência"}
          </h4>
          {acao.acao === "criar" ? (
            <>
              <label className="block text-sm">
                Tipo
                <select
                  className="mt-1 h-10 w-full rounded border bg-card px-2"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as typeof tipo)}
                  disabled={busy}
                >
                  {TIPOS_OCORRENCIA.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                Descrição
                <textarea
                  className="mt-1 min-h-20 w-full rounded border bg-card p-2"
                  required
                  minLength={5}
                  maxLength={1000}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  disabled={busy}
                />
              </label>
              <label className="block text-sm">
                Responsável
                <Input
                  required
                  minLength={2}
                  maxLength={120}
                  value={responsavel}
                  onChange={(e) => setResponsavel(e.target.value)}
                  disabled={busy}
                />
              </label>
              <label className="block text-sm">
                Prazo de tratamento
                <Input
                  type="date"
                  required
                  value={prazo}
                  onChange={(e) => setPrazo(e.target.value)}
                  disabled={busy}
                />
              </label>
            </>
          ) : (
            <label className="block text-sm">
              {acao.acao === "resolver" ? "Resolução adotada" : "Motivo da reabertura"}
              <textarea
                className="mt-1 min-h-20 w-full rounded border bg-card p-2"
                required
                minLength={5}
                maxLength={1000}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                disabled={busy}
              />
            </label>
          )}
          {erro && (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? "Salvando…" : "Salvar ocorrência"}
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setAcao(null)}>
              Cancelar
            </Button>
          </div>
        </form>
      )}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar ocorrências">
        {["abertas", "resolvidas", "todas"].map((f) => (
          <button
            key={f}
            type="button"
            className="rounded-md border px-3 py-1 text-xs capitalize aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            aria-pressed={filtro === f}
            onClick={() => setFiltro(f)}
          >
            {f}
          </button>
        ))}
      </div>
      <ul className="max-h-96 space-y-3 overflow-y-auto">
        {ocorrencias
          .filter(
            (o) =>
              filtro === "todas" || (filtro === "abertas" ? !o.resolvida_em : !!o.resolvida_em),
          )
          .slice()
          .reverse()
          .map((o) => (
            <li key={o.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap justify-between gap-2">
                <strong className="text-sm">{o.tipo}</strong>
                <span
                  className={`text-xs ${!o.resolvida_em && o.prazo < hoje ? "text-destructive" : "text-muted-foreground"}`}
                >
                  {o.resolvida_em ? "Resolvida" : o.prazo < hoje ? "Prazo vencido" : "Aberta"}
                </span>
              </div>
              <p className="my-2 whitespace-pre-wrap break-words text-sm">{o.descricao}</p>
              <p className="text-xs text-muted-foreground">
                Responsável: {o.responsavel} · Prazo: {formatDateBR(o.prazo)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Aberta por {o.criada_por} em {instante(o.criada_em)}
              </p>
              {o.resolvida_em && (
                <div className="mt-3 rounded bg-muted p-2">
                  <p className="whitespace-pre-wrap break-words text-sm">{o.resolucao}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Resolvida por {o.resolvida_por} em {instante(o.resolvida_em)}
                  </p>
                </div>
              )}
              {!acao &&
                (pode && !o.resolvida_em ? (
                  <Button
                    className="mt-3"
                    size="sm"
                    variant="outline"
                    onClick={() => abrir("resolver", o)}
                  >
                    Resolver ocorrência
                  </Button>
                ) : admin && o.resolvida_em ? (
                  <Button
                    className="mt-3"
                    size="sm"
                    variant="ghost"
                    onClick={() => abrir("reabrir", o)}
                  >
                    Reabrir ocorrência
                  </Button>
                ) : null)}
            </li>
          ))}
      </ul>
      {!ocorrencias.length && (
        <p className="text-sm text-muted-foreground">Nenhuma ocorrência registrada.</p>
      )}
    </section>
  );
}
