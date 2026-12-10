import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, ArrowUpRight } from "lucide-react";
import { avisosViagem, type RegraAviso } from "@/lib/notificacoes";
import type { Viagem } from "@/lib/viagens-api";
import { Button } from "@/components/ui/button";
export function CentralNotificacoes({
  viagens,
  agora,
  onOpen,
}: {
  viagens: Viagem[];
  agora: Date;
  onOpen: (id: string) => void;
}) {
  const [filtro, setFiltro] = useState("pendentes"),
    [busy, setBusy] = useState<string | null>(null),
    [erro, setErro] = useState("");
  const qc = useQueryClient();
  const avisos = useMemo(
    () =>
      viagens
        .flatMap((v) => avisosViagem(v, agora).map((a) => ({ ...a, viagem: v })))
        .sort(
          (a, b) =>
            b.prioridade - a.prioridade || a.viagem.updated_at.localeCompare(b.viagem.updated_at),
        ),
    [viagens, agora],
  );
  const pendentes = avisos.filter((a) => !a.tratado).length;
  async function tratar(id: string, regra: RegraAviso, versao: string, tratado: boolean) {
    if (busy) return;
    setBusy(id + regra);
    setErro("");
    try {
      const r = await fetch(`/api/viagens/${encodeURIComponent(id)}/avisos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regra, versao, tratado }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.erro || "Não foi possível atualizar o aviso.");
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      await qc.invalidateQueries({ queryKey: ["viagens"] });
      setBusy(null);
    }
  }
  const visiveis = avisos.filter(
    (a) => filtro === "todos" || (filtro === "pendentes" ? !a.tratado : a.tratado),
  );
  return (
    <section
      className="space-y-5 rounded-2xl border bg-card p-4 sm:p-6"
      aria-label="Central de notificações"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <Bell className="size-5 text-primary" />
            Central de notificações
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {pendentes} avisos pendentes · {avisos.length - pendentes} tratados neste recorte
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Situação dos avisos">
          {["pendentes", "tratados", "todos"].map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filtro === f}
              onClick={() => setFiltro(f)}
              className="rounded-lg border px-3 py-2 text-sm capitalize aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {f}
            </button>
          ))}
        </div>
      </div>
      <p className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
        Tratar confirma que sua conta conferiu o aviso; a pendência operacional permanece até ser
        resolvida. Avisos são renovados após uma atualização da viagem ou na virada do dia no fuso
        da viagem. Quando a pendência é resolvida, seu aviso sai da central. A conta administrativa
        compartilhada usa a mesma marcação. O recorte segue busca, período, origem, base e modal.
      </p>
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
      <div className="max-h-[65dvh] space-y-3 overflow-y-auto">
        {visiveis.map((a) => (
          <article
            key={a.viagem.id + a.regra}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md px-2 py-1 text-xs ${a.prioridade === 3 ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}
                >
                  {a.prioridade === 3 ? "Alta prioridade" : "Atenção"}
                </span>
                {a.tratado && (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <CheckCheck className="size-3" />
                    Tratado
                  </span>
                )}
              </div>
              <h3 className="mt-2 font-semibold">{a.titulo}</h3>
              <p className="mt-1 break-words text-xs text-muted-foreground">
                MC {a.viagem.mc} · {a.viagem.base?.split(" - ").at(-1) || "Sem base"} ·{" "}
                {[a.viagem.via_uf, ...a.viagem.trecho].join(" → ")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => onOpen(a.viagem.id)}
                aria-label={`Abrir viagem MC ${a.viagem.mc}: ${a.titulo}`}
              >
                Abrir viagem
                <ArrowUpRight className="size-4" />
              </Button>
              <Button
                variant={a.tratado ? "ghost" : "default"}
                disabled={!!busy}
                onClick={() => void tratar(a.viagem.id, a.regra, a.versao, !a.tratado)}
                aria-label={`${a.tratado ? "Marcar como pendente" : "Marcar como tratado"}: MC ${a.viagem.mc}, ${a.titulo}`}
              >
                {busy === a.viagem.id + a.regra
                  ? "Salvando…"
                  : a.tratado
                    ? "Marcar como pendente"
                    : "Marcar como tratado"}
              </Button>
            </div>
          </article>
        ))}
        {!visiveis.length && (
          <p className="py-12 text-center text-sm text-muted-foreground">
            Nenhum aviso neste filtro.
          </p>
        )}
      </div>
    </section>
  );
}
