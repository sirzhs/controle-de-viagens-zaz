import { usePapel } from "@/lib/acesso-client";
import { CAMPOS_AUDITORIA } from "@/lib/auditoria";
import type { Viagem } from "@/lib/viagens-api";
import { fusoViagem } from "@/lib/fusos";
export function HistoricoAlteracoes({ viagem: v }: { viagem: Viagem }) {
  if (usePapel() !== "admin") return null;
  const formato = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: fusoViagem(v),
  });
  return (
    <section
      className="space-y-3 rounded-xl border bg-card p-4"
      aria-label="Histórico de alterações"
    >
      <h3 className="font-semibold">Histórico de alterações</h3>
      <p className="text-xs text-muted-foreground">
        Registra novas alterações a partir desta versão. A conta administrativa compartilhada
        aparece como Administração. O histórico acompanha a viagem e seus backups. A exclusão da
        viagem também remove este histórico.
      </p>
      <div className="max-h-96 space-y-3 overflow-y-auto">
        {v.auditoria
          ?.slice()
          .reverse()
          .map((e) => (
            <details key={e.id} className="rounded-lg border p-3">
              <summary className="cursor-pointer break-words text-sm">
                <strong>{e.ator.nome}</strong> · {e.acao}
                <span className="mt-1 block text-xs text-muted-foreground">
                  {Number.isNaN(Date.parse(e.em))
                    ? "Data indisponível"
                    : formato.format(new Date(e.em))}{" "}
                  · {e.alteracoes.length} campo(s)
                </span>
              </summary>
              <dl className="mt-3 space-y-3">
                {e.alteracoes.map((a, i) => (
                  <div key={i} className="rounded bg-muted/60 p-2">
                    <dt className="text-xs font-semibold">
                      {CAMPOS_AUDITORIA[a.campo.split(".")[0]!] ?? a.campo}
                    </dt>
                    <dd className="mt-1 grid gap-2 text-xs sm:grid-cols-2">
                      <div>
                        <span className="text-muted-foreground">Antes</span>
                        <pre className="mt-1 whitespace-pre-wrap break-all font-sans">
                          {a.antes}
                        </pre>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Depois</span>
                        <pre className="mt-1 whitespace-pre-wrap break-all font-sans">
                          {a.depois}
                        </pre>
                      </div>
                    </dd>
                  </div>
                ))}
              </dl>
              {!e.alteracoes.length && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Registro de criação ou atualização do acompanhamento.
                </p>
              )}
            </details>
          ))}
      </div>
      {!v.auditoria?.length && (
        <p className="text-sm text-muted-foreground">
          Ainda não há alterações registradas nesta versão.
        </p>
      )}
    </section>
  );
}
