import { useState } from "react";
import { ArrowDown, ArrowUp, Flag, X } from "lucide-react";
import { BR_UFS, BR_VIEWBOX } from "@/lib/brasil-geo";
import { addUf, moveUf, type UF } from "@/lib/viagens";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  readOnly?: boolean;
  via: UF | "";
  trecho: UF[];
  onViaChange: (uf: UF) => void;
  onTrechoChange: (t: UF[]) => void;
  error?: string | undefined;
  viaError?: string | undefined;
};

const NOMES = Object.fromEntries(BR_UFS.map((u) => [u.uf, u.nome])) as Record<string, string>;

export function TrechoPicker({ via, trecho, onViaChange, onTrechoChange, error, viaError, readOnly = false }: Props) {
  const [mode, setMode] = useState<"via" | "trecho">(via ? "trecho" : "via");

  const select = (uf: UF) => {
    if (readOnly) return;
    if (mode === "via") {
      onViaChange(uf);
      if (trecho.includes(uf)) onTrechoChange(trecho.filter((t) => t !== uf));
      setMode("trecho");
      return;
    }
    if (uf === via) return;
    onTrechoChange(trecho.includes(uf) ? trecho.filter((t) => t !== uf) : addUf(trecho, uf));
  };

  const stateOf = (uf: string) => (uf === via ? "start" : trecho.includes(uf as UF) ? "route" : "none");

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="space-y-2">
        <div role="radiogroup" aria-label="O que o clique no mapa define" className="inline-flex rounded-md border bg-muted p-0.5 text-sm">
          {(["via", "trecho"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={cn(
                "rounded px-3 py-1.5 font-medium transition-colors",
                mode === m ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
              )}
            >
              {m === "via" ? "Definir UF inicial" : "Adicionar ao trecho"}
            </button>
          ))}
        </div>
        <div className="rounded-md border bg-card p-2">
          <svg viewBox={BR_VIEWBOX} className="mx-auto h-auto w-full max-w-[520px]" role="group" aria-label="Mapa do Brasil por UF">
            {BR_UFS.map((u) => {
              const st = stateOf(u.uf);
              const ordem = trecho.indexOf(u.uf as UF);
              return (
                <g key={u.uf}>
                  <path
                    d={u.d}
                    className="uf-shape"
                    data-state={st}
                    tabIndex={readOnly ? -1 : 0}
                    role="button"
                    aria-label={`${u.nome} (${u.uf})${st === "start" ? ", UF inicial" : ordem >= 0 ? `, posição ${ordem + 1} do trecho` : ""}`}
                    aria-pressed={st !== "none"}
                    aria-disabled={readOnly}
                    onClick={() => select(u.uf as UF)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        select(u.uf as UF);
                      }
                    }}
                  >
                    <title>{u.nome}</title>
                  </path>
                  <text x={u.cx} y={u.cy} textAnchor="middle" dominantBaseline="middle" className="uf-label" data-state={st}>
                    {st === "start" ? `▶${u.uf}` : ordem >= 0 ? `${ordem + 1}·${u.uf}` : u.uf}
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="mt-2 flex flex-wrap gap-4 px-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-map-start" /> UF inicial (Via)</span>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-map-route" /> UFs do trecho</span>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor="via-select" className="text-sm font-medium">Via (UF inicial) <span className="text-destructive">*</span></label>
          <select
            id="via-select"
            value={via}
            onChange={(e) => e.target.value && select_via(e.target.value as UF)}
            className="mt-1 h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
            aria-invalid={!!viaError}
          >
            <option value="">Selecione…</option>
            {BR_UFS.map((u) => <option key={u.uf} value={u.uf}>{u.uf} — {u.nome}</option>)}
          </select>
          {viaError && <p className="mt-1 text-xs text-destructive">{viaError}</p>}
        </div>

        <div>
          <label htmlFor="trecho-add" className="text-sm font-medium">Adicionar UF ao trecho</label>
          <select
            id="trecho-add"
            value=""
            onChange={(e) => e.target.value && onTrechoChange(addUf(trecho, e.target.value as UF))}
            className="mt-1 h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
          >
            <option value="">Selecione…</option>
            {BR_UFS.filter((u) => u.uf !== via && !trecho.includes(u.uf as UF)).map((u) => (
              <option key={u.uf} value={u.uf}>{u.uf} — {u.nome}</option>
            ))}
          </select>
        </div>

        <div>
          <p className="text-sm font-medium">Trecho em ordem</p>
          <ol className="mt-1 space-y-1" aria-label="UFs do trecho em ordem">
            {via && (
              <li className="flex items-center gap-2 rounded-md border border-map-start/50 bg-accent px-2 py-1.5 text-sm">
                <Flag className="size-4 text-accent-foreground" aria-hidden />
                <span className="font-mono font-semibold">{via}</span>
                <span className="truncate text-muted-foreground">{NOMES[via]} · início</span>
              </li>
            )}
            {trecho.length === 0 && (
              <li className="rounded-md border border-dashed px-2 py-3 text-center text-xs text-muted-foreground">
                Nenhuma UF no trecho ainda.
              </li>
            )}
            {trecho.map((uf, i) => (
              <li key={uf} className="flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-sm">
                <span className="w-5 text-xs text-muted-foreground">{i + 1}.</span>
                <span className="font-mono font-semibold">{uf}</span>
                <span className="flex-1 truncate text-muted-foreground">{NOMES[uf]}</span>
                <Button type="button" size="icon" variant="ghost" className="size-8" disabled={i === 0}
                  onClick={() => onTrechoChange(moveUf(trecho, i, -1))} aria-label={`Mover ${uf} para cima`}>
                  <ArrowUp className="size-4" />
                </Button>
                <Button type="button" size="icon" variant="ghost" className="size-8" disabled={i === trecho.length - 1}
                  onClick={() => onTrechoChange(moveUf(trecho, i, 1))} aria-label={`Mover ${uf} para baixo`}>
                  <ArrowDown className="size-4" />
                </Button>
                <Button type="button" size="icon" variant="ghost" className="size-8 text-destructive"
                  onClick={() => onTrechoChange(trecho.filter((t) => t !== uf))} aria-label={`Remover ${uf}`}>
                  <X className="size-4" />
                </Button>
              </li>
            ))}
          </ol>
          {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
        </div>
      </div>
    </div>
  );

  function select_via(uf: UF) {
    onViaChange(uf);
    if (trecho.includes(uf)) onTrechoChange(trecho.filter((t) => t !== uf));
  }
}
