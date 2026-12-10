import { comparativoViagem, documentoSchema } from "@/lib/operacao";
import { formatDateBR } from "@/lib/viagens";
import { diferencaDias } from "@/lib/acompanhamento";
import type { Viagem } from "@/lib/viagens-api";
const desvio = (n: number | null) =>
  n === null
    ? "Sem dados para comparar"
    : n === 0
      ? "Na data prevista"
      : n > 0
        ? `${n} dia(s) após o previsto`
        : `${Math.abs(n)} dia(s) antes do previsto`;
export function OperacaoViagem({ viagem: v }: { viagem: Viagem }) {
  const c = comparativoViagem(v);
  return (
    <div className="space-y-4">
      <section className="rounded-xl border bg-card p-4" aria-label="Planejado e realizado">
        <h3 className="mb-3 font-semibold">Planejado × realizado</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr>
                <th className="p-2">Marco</th>
                <th className="p-2">Planejado</th>
                <th className="p-2">Realizado</th>
                <th className="p-2">Desvio</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Início", c.inicioPrevisto, v.inicio_em, c.desvioInicio],
                ["Conclusão", c.previsto, v.conclusao_em, c.desvioFim],
              ].map(([nome, p, r, d]) => (
                <tr key={String(nome)} className="border-t">
                  <td className="p-2">{nome}</td>
                  <td className="p-2">{formatDateBR(p as string)}</td>
                  <td className="p-2">{formatDateBR(r as string)}</td>
                  <td className="p-2">{desvio(d as number | null)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Sem conclusão planejada explícita, usa o prazo contado a partir do início registrado. A
          data do cadastro não é presumida como início planejado.
        </p>
      </section>
      <section className="space-y-3 rounded-xl border bg-card p-4" aria-label="Trechos multimodais">
        <h3 className="font-semibold">Trechos multimodais</h3>
        {v.etapas?.length ? (
          v.etapas.map((e, i) => (
            <div key={i} className="rounded-lg border-l-4 border-primary bg-muted/50 p-3">
              <div className="flex flex-wrap justify-between gap-2">
                <strong className="text-sm">
                  {i + 1}. {e.origem} → {e.destino}
                </strong>
                <span className="text-xs">
                  {e.modal} · {e.fim ? "Concluída" : e.inicio ? "Em andamento" : "Planejada"}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Responsável: {e.responsavel || "Não definido"}
              </p>
              <p className="mt-2 text-xs">
                Previsto: {formatDateBR(e.prevista_inicio)} → {formatDateBR(e.prevista_fim)}
              </p>
              <p className="text-xs">
                Realizado: {formatDateBR(e.inicio)} → {formatDateBR(e.fim)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {desvio(e.prevista_fim && e.fim ? diferencaDias(e.prevista_fim, e.fim) : null)}
              </p>
            </div>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">
            Sem etapas detalhadas. A administração pode cadastrá-las ao editar a viagem.
          </p>
        )}
      </section>
      <section
        className="space-y-3 rounded-xl border bg-card p-4"
        aria-label="Documentos da viagem"
      >
        <h3 className="font-semibold">Documentos da viagem</h3>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <p>
            MC: <strong>{v.mc}</strong>
          </p>
          <p>
            MDF: <strong>{v.mdf || "Não informado"}</strong>
          </p>
          <p>
            CIOT: <strong>{v.ciot || "Não informado"}</strong>
          </p>
          <p>
            Situação: <strong>{v.status_ciot}</strong>
          </p>
        </div>
        {v.documentos?.length ? (
          <ul className="space-y-2">
            {v.documentos.map((d, i) => (
              <li key={i}>
                {documentoSchema.safeParse(d).success ? (
                  <a
                    className="text-sm text-primary underline"
                    href={d.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {d.tipo} · {d.nome} ↗
                  </a>
                ) : (
                  <span className="text-xs text-destructive">Referência inválida</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">
            Sem referências de arquivos. A administração pode adicionar links de comprovantes e
            documentos na edição.
          </p>
        )}
        <p className="text-[11px] text-muted-foreground">
          Os arquivos permanecem no serviço de origem, que controla as permissões de acesso.
        </p>
      </section>
    </div>
  );
}
