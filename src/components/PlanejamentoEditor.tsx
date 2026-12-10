import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MODAIS, type ViagemForm } from "@/lib/viagens";
export function PlanejamentoEditor({
  value,
  onChange,
  secao = "todos",
}: {
  secao?: "todos" | "planejamento" | "documentos";
  value: ViagemForm;
  onChange: (v: ViagemForm) => void;
}) {
  const plano = value.planejamento ?? { inicio: "", fim: "" };
  const etapas = value.etapas ?? [];
  const docs = value.documentos ?? [];
  return (
    <section
      className="space-y-5 rounded-xl border bg-card p-5"
      aria-label={secao === "documentos" ? "Referências de documentos" : "Planejamento"}
    >
      <div>
        <h2 className="font-semibold">
          {secao === "documentos" ? "Referências de documentos" : "Planejamento e etapas"}
        </h2>
        <p className="text-xs text-muted-foreground">
          Administração • Datas planejadas independentes do prazo operacional. Até 12 etapas e 10
          referências de documentos.
        </p>
      </div>
      {secao !== "documentos" && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["inicio", "fim"] as const).map((k) => (
              <label key={k} className="text-sm">
                {k === "inicio" ? "Início previsto" : "Conclusão prevista"}
                <Input
                  type="date"
                  value={plano[k]}
                  onChange={(e) =>
                    onChange({ ...value, planejamento: { ...plano, [k]: e.target.value } })
                  }
                />
              </label>
            ))}
          </div>
          <h3 className="text-sm font-semibold">Etapas multimodais</h3>
          {etapas.map((etapa, i) => (
            <fieldset
              key={i}
              className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2 lg:grid-cols-3"
            >
              <legend className="px-1 text-xs">Etapa {i + 1}</legend>
              <label className="text-xs">
                Modal
                <select
                  className="mt-1 h-10 w-full rounded-md border bg-card px-2"
                  value={etapa.modal}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      etapas: etapas.map((x, j) =>
                        j === i ? { ...x, modal: e.target.value as typeof x.modal } : x,
                      ),
                    })
                  }
                >
                  {MODAIS.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              {(
                [
                  "origem",
                  "destino",
                  "responsavel",
                  "prevista_inicio",
                  "prevista_fim",
                  "inicio",
                  "fim",
                ] as const
              ).map((k) => (
                <label key={k} className="text-xs">
                  {
                    {
                      origem: "Origem",
                      destino: "Destino",
                      responsavel: "Responsável",
                      prevista_inicio: "Início previsto",
                      prevista_fim: "Fim previsto",
                      inicio: "Início realizado",
                      fim: "Fim realizado",
                    }[k]
                  }
                  <Input
                    type={["origem", "destino", "responsavel"].includes(k) ? "text" : "date"}
                    maxLength={100}
                    value={etapa[k]}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        etapas: etapas.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)),
                      })
                    }
                  />
                </label>
              ))}
              <Button
                type="button"
                variant="ghost"
                onClick={() => onChange({ ...value, etapas: etapas.filter((_, j) => j !== i) })}
              >
                Remover etapa {i + 1}
              </Button>
            </fieldset>
          ))}
          <Button
            type="button"
            variant="outline"
            disabled={etapas.length >= 12}
            onClick={() =>
              onChange({
                ...value,
                etapas: [
                  ...etapas,
                  {
                    modal: "Rodoviário",
                    origem: "",
                    destino: "",
                    responsavel: "",
                    prevista_inicio: "",
                    prevista_fim: "",
                    inicio: "",
                    fim: "",
                  },
                ],
              })
            }
          >
            Adicionar etapa
          </Button>
        </>
      )}
      {secao !== "planejamento" && (
        <>
          <h3 className="text-sm font-semibold">Referências de documentos</h3>
          <p className="text-xs text-muted-foreground">
            Cole links HTTPS de arquivos já armazenados pela empresa. O acesso ao arquivo segue as
            permissões do serviço de origem.
          </p>
          {docs.map((doc, i) => (
            <div key={i} className="grid gap-2 rounded-xl border p-3 sm:grid-cols-2">
              <label className="text-xs">
                Tipo
                <select
                  className="h-10 w-full rounded-md border bg-card px-2"
                  value={doc.tipo}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      documentos: docs.map((x, j) =>
                        j === i ? { ...x, tipo: e.target.value as typeof x.tipo } : x,
                      ),
                    })
                  }
                >
                  {["MC", "MDF", "CIOT", "Comprovante", "Outro"].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs">
                Nome
                <Input
                  maxLength={100}
                  value={doc.nome}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      documentos: docs.map((x, j) =>
                        j === i ? { ...x, nome: e.target.value } : x,
                      ),
                    })
                  }
                />
              </label>
              <label className="text-xs sm:col-span-2">
                Link HTTPS
                <Input
                  type="url"
                  maxLength={1000}
                  value={doc.url}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      documentos: docs.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)),
                    })
                  }
                />
              </label>
              <Button
                type="button"
                variant="ghost"
                onClick={() => onChange({ ...value, documentos: docs.filter((_, j) => j !== i) })}
              >
                Remover referência {i + 1}
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            disabled={docs.length >= 10}
            onClick={() =>
              onChange({
                ...value,
                documentos: [...docs, { tipo: "Comprovante", nome: "", url: "" }],
              })
            }
          >
            Adicionar referência
          </Button>
        </>
      )}
    </section>
  );
}
