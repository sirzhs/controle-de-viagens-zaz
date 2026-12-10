import { relatorioBases, baixarCsv } from "@/lib/relatorios";
import { comparativoViagem } from "@/lib/operacao";
import { formatDateBR, temDoisDocumentos } from "@/lib/viagens";
import type { Viagem } from "@/lib/viagens-api";
import { Button } from "@/components/ui/button";
export function RelatoriosDocumentos({
  viagens,
  agora,
  aba,
  admin,
  onOpen,
}: {
  viagens: Viagem[];
  agora: Date;
  aba: "documentos" | "relatorios";
  admin: boolean;
  onOpen: (id: string) => void;
}) {
  const bases = relatorioBases(viagens, agora);
  return (
    <section
      className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6"
      aria-label={aba === "documentos" ? "Central de documentos" : "Relatórios operacionais"}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">
            {aba === "documentos" ? "Central de documentos" : "Desempenho da operação"}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Este recorte respeita todos os filtros acima. O período considera a data de saída do
            cadastro.
          </p>
        </div>
        {admin && (
          <Button
            variant="outline"
            onClick={() =>
              baixarCsv(
                `${aba}-zaz.csv`,
                aba === "documentos"
                  ? [
                      ["MC", "MDF", "CIOT", "Situação CIOT", "Referências"],
                      ...viagens.map((v) => [
                        v.mc,
                        v.mdf || "",
                        v.ciot || "",
                        v.status_ciot,
                        v.documentos?.length ?? 0,
                      ]),
                    ]
                  : [
                      [
                        "Base",
                        "Viagens",
                        "Concluídas",
                        "Avaliáveis",
                        "No prazo",
                        "Com pendências",
                        "Dias de atraso acumulados",
                      ],
                      ...bases.map((b) => [
                        b.base,
                        b.total,
                        b.concluidas,
                        b.avaliadas,
                        b.noPrazo,
                        b.pendencias,
                        b.atrasoDias,
                      ]),
                    ],
              )
            }
          >
            Exportar relatório CSV
          </Button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="console-table w-full text-left text-sm">
          <thead>
            <tr>
              {(aba === "documentos"
                ? ["Viagem", "MC/MDF", "CIOT", "Comprovantes / referências"]
                : ["Base", "Viagens", "Concluídas", "No prazo", "Com pendências"]
              ).map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {aba === "documentos"
              ? viagens.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <button
                        className="font-semibold text-primary hover:underline"
                        onClick={() => onOpen(v.id)}
                      >
                        MC {v.mc}
                      </button>
                      <p className="text-xs text-muted-foreground">
                        {v.base?.split(" - ").at(-1) || "Sem base"}
                      </p>
                    </td>
                    <td>
                      <p>
                        {temDoisDocumentos(v.mc) ? "2 MC" : "1 MC"} ·{" "}
                        {v.mdf ? (temDoisDocumentos(v.mdf) ? "2 MDF" : "1 MDF") : "MDF pendente"}
                      </p>
                      <p className="text-xs text-muted-foreground">{v.mdf}</p>
                    </td>
                    <td>
                      {v.status_ciot}
                      <p className="text-xs text-muted-foreground">{v.ciot || "—"}</p>
                    </td>
                    <td>
                      {v.documentos?.length ?? 0} referência(s)
                      <p className="text-xs text-muted-foreground">
                        {v.documentos?.filter((d) => d.tipo === "Comprovante").length ?? 0}{" "}
                        comprovante(s)
                      </p>
                    </td>
                  </tr>
                ))
              : bases.map((b) => (
                  <tr key={b.base}>
                    <td className="font-medium">{b.base}</td>
                    <td>{b.total}</td>
                    <td>{b.concluidas}</td>
                    <td>
                      {b.avaliadas ? `${Math.round((b.noPrazo / b.avaliadas) * 100)}%` : "—"}
                      <p className="text-xs text-muted-foreground">
                        {b.noPrazo}/{b.avaliadas} avaliáveis
                      </p>
                    </td>
                    <td>{b.pendencias}</td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {aba === "relatorios" && (
        <>
          <h3 className="pt-3 font-semibold">Planejado × realizado por viagem</h3>
          <p className="text-xs text-muted-foreground">
            Só calcula desvios quando existem as duas datas. Pontualidade usa a conclusão planejada
            explícita ou o prazo operacional.
          </p>
          <div className="max-h-96 overflow-auto">
            <table className="console-table w-full text-left text-xs">
              <thead>
                <tr>
                  {["MC", "Conclusão prevista", "Conclusão realizada", "Desvio"].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {viagens.map((v) => {
                  const c = comparativoViagem(v);
                  return (
                    <tr key={v.id}>
                      <td>
                        <button
                          className="font-semibold text-primary hover:underline"
                          onClick={() => onOpen(v.id)}
                        >
                          {v.mc}
                        </button>
                      </td>
                      <td>{formatDateBR(c.previsto)}</td>
                      <td>{formatDateBR(v.conclusao_em)}</td>
                      <td>
                        {c.desvioFim === null
                          ? "Sem comparação"
                          : c.desvioFim === 0
                            ? "Na data prevista"
                            : `${Math.abs(c.desvioFim)} dia(s) ${c.desvioFim > 0 ? "depois" : "antes"}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {!viagens.length && (
        <p className="py-6 text-sm text-muted-foreground">Nenhuma viagem neste recorte.</p>
      )}
    </section>
  );
}
