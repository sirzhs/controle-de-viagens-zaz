import { useState } from "react";
import { Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { lerVisoesSalvas, salvarVisoesSalvas, type FiltrosViagens, type VisaoSalva } from "@/lib/viagens-painel";

export function VisoesFiltrosViagens({ filtros, onApply }: { filtros: FiltrosViagens; onApply: (filtros: FiltrosViagens) => void }) {
  const [visoes, setVisoes] = useState(lerVisoesSalvas);
  const [open, setOpen] = useState(false);
  const [nome, setNome] = useState("");
  function gravar(novas: VisaoSalva[]) {
    if (!salvarVisoesSalvas(novas)) {
      toast.error("O navegador bloqueou o armazenamento dos filtros.");
      return false;
    }
    setVisoes(novas);
    return true;
  }
  return <>
    <select aria-label="Visões salvas" className="h-10 min-w-0 max-w-52 rounded-lg border border-input bg-card px-3 text-sm" value="" onChange={(event) => {
      const visao = visoes.find((item) => item.nome === event.target.value);
      if (visao) onApply({ ...visao.filtros });
    }}>
      <option value="">Visões salvas{visoes.length ? ` (${visoes.length})` : ""}</option>
      {visoes.map((visao) => <option key={visao.nome}>{visao.nome}</option>)}
    </select>
    <Button type="button" variant="outline" onClick={() => { setNome(""); setOpen(true); }}><Save aria-hidden="true" /> Salvar filtros</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader><DialogTitle>Salvar uma visão de filtros</DialogTitle><DialogDescription>Guarde base, modal, período e situação neste navegador. A busca por texto é temporária.</DialogDescription></DialogHeader>
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          const titulo = nome.trim();
          if (!titulo) return;
          const restantes = visoes.filter((visao) => visao.nome !== titulo);
          if (restantes.length >= 10) { toast.error("Use até 10 visões salvas."); return; }
          if (gravar([...restantes, { nome: titulo, filtros: { ...filtros, q: "" } }])) {
            setOpen(false);
            toast.success("Visão de filtros salva.");
          }
        }}>
          <label htmlFor="nome-visao" className="text-sm font-medium">Nome da visão</label>
          <Input id="nome-visao" required maxLength={60} placeholder="Ex.: Manaus — em andamento" value={nome} onChange={(event) => setNome(event.target.value)} />
          <Button type="submit" disabled={!nome.trim()}>Salvar visão</Button>
        </form>
        {visoes.length > 0 && <div className="space-y-2 border-t pt-3">
          <h3 className="text-sm font-medium">Visões neste navegador</h3>
          {visoes.map((visao) => <div key={visao.nome} className="flex items-center justify-between gap-3 text-sm"><span className="break-words">{visao.nome}</span><Button type="button" size="icon" variant="ghost" aria-label={`Remover visão ${visao.nome}`} onClick={() => gravar(visoes.filter((item) => item.nome !== visao.nome))}><Trash2 aria-hidden="true" /></Button></div>)}
        </div>}
      </DialogContent>
    </Dialog>
  </>;
}
