import { RastreioAereo } from "@/components/RastreioAereo";
import { ArrowUpRight, Compass, Fuel, MapPinned, Route, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AtalhoQualP({ compacto = false }: { compacto?: boolean }) {
  return (
    <Button
      asChild
      variant={compacto ? "outline" : "default"}
      className={compacto ? "" : "h-11 rounded-lg px-5"}
    >
      <a
        href="https://qualp.com.br/"
        target="_blank"
        rel="noopener noreferrer"
        referrerPolicy="no-referrer"
      >
        {compacto ? <Route aria-hidden="true" /> : <Compass aria-hidden="true" />}
        {compacto ? "Consultar rota no QualP" : "Abrir QualP"}
        <ArrowUpRight aria-hidden="true" />
        <span className="sr-only"> — abre em nova aba</span>
      </a>
    </Button>
  );
}
export function FerramentasOperacao() {
  return (
    <section className="tools-workspace space-y-5" aria-label="Ferramentas da operação">
      <header className="tools-hero overflow-hidden rounded-2xl border p-6 sm:p-8">
        <div className="relative z-10 max-w-2xl">
          <p className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-widest">
            <Compass className="size-4" aria-hidden="true" />
            Apoio à operação
          </p>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Ferramentas para planejar melhor
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed opacity-85">
            Acesse os serviços de apoio à logística e mantenha o controle das viagens organizado
            aqui na ZAZ.
          </p>
        </div>
      </header>
      <article className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="p-5 sm:p-7">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <span className="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary">
                <MapPinned className="size-6" aria-hidden="true" />
              </span>
              <span className="rounded-full border bg-muted/50 px-3 py-1 text-xs text-muted-foreground">
                Serviço externo · Rodoviário
              </span>
            </div>
            <h3 className="text-2xl font-semibold">QualP</h3>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Consulte rotas, pedágios, combustível, distância e tempo no site oficial do QualP.
              Depois, continue o planejamento e o cadastro da viagem no nosso sistema.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {[
                { nome: "Rotas", Icon: Route },
                { nome: "Pedágios", Icon: MapPinned },
                { nome: "Combustível", Icon: Fuel },
              ].map(({ nome, Icon }) => (
                <span
                  key={nome}
                  className="inline-flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs"
                >
                  <Icon className="size-3.5 text-primary" aria-hidden="true" />
                  {nome}
                </span>
              ))}
            </div>
            <div className="mt-7">
              <AtalhoQualP />
            </div>
            <p className="mt-3 text-xs text-muted-foreground">qualp.com.br · Abre em outra aba.</p>
          </div>
          <aside className="tools-guide border-t bg-muted/40 p-5 sm:p-7 lg:border-l lg:border-t-0">
            <h4 className="mb-5 text-sm font-semibold">Como usar na sua operação</h4>
            <ol className="space-y-5">
              {[
                {
                  titulo: "Planeje no QualP",
                  texto: "Informe a rota e as características do veículo diretamente no serviço.",
                },
                {
                  titulo: "Volte ao cadastro da ZAZ",
                  texto: "Confira motorista, veículo, documentos e rota nas quatro etapas.",
                },
                {
                  titulo: "Acompanhe a viagem",
                  texto:
                    "Use nossa torre de controle, as ocorrências e os alertas para seguir a operação.",
                },
              ].map((p, i) => (
                <li key={p.titulo} className="flex gap-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full border bg-card text-xs font-semibold text-primary">
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-sm font-medium">{p.titulo}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{p.texto}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-7 flex gap-2 rounded-lg border bg-card p-3 text-xs text-muted-foreground">
              <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <p>
                O acesso é por link. Dados da viagem não são enviados automaticamente e os
                resultados não são importados. O serviço externo define seu próprio acesso e suas
                condições de uso.
              </p>
            </div>
          </aside>
        </div>
      </article>
      <RastreioAereo />
      <p className="px-1 text-xs text-muted-foreground">
        Outras ferramentas serão adicionadas nas próximas etapas, conforme as necessidades da
        operação.
      </p>
    </section>
  );
}
