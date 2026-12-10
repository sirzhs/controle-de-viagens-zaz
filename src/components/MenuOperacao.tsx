import { ChartNoAxesCombined, FileText, Radar, Route, Wrench } from "lucide-react";
import type { ModuloOperacao } from "@/lib/navegacao-operacao";
const modulos = [
  { valor: "viagens", nome: "Operação", Icon: Route },
  { valor: "torre", nome: "Torre de controle", Icon: Radar },
  { valor: "documentos", nome: "Documentos", Icon: FileText },
  { valor: "relatorios", nome: "Relatórios", Icon: ChartNoAxesCombined },
  { valor: "ferramentas", nome: "Ferramentas", Icon: Wrench },
] as const;
export function MenuOperacao({ modulo, selecionar }: { modulo: ModuloOperacao | null; selecionar: (modulo: ModuloOperacao) => void }) {
  return <div className="console-operation-menu" role="group" aria-label="Módulos da operação">
    {modulos.map(({ valor, nome, Icon }) => <button type="button" key={valor} aria-pressed={modulo === valor} onClick={() => selecionar(valor)}>
      <Icon className="size-4 shrink-0" aria-hidden="true" />{nome}
    </button>)}
  </div>;
}
