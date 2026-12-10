import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { listViagens } from "@/lib/viagens-api";
import {
  colunasImportacao,
  lerCsv,
  prepararImportacao,
  type LinhaImportacao,
} from "@/lib/importacao";
export function ImportarPlanilha() {
  const [aberto, setAberto] = useState(false),
    [linhas, setLinhas] = useState<LinhaImportacao[]>([]),
    [erro, setErro] = useState(""),
    [busy, setBusy] = useState(false),
    [progresso, setProgresso] = useState(0);
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  function modelo() {
    const blob = new Blob(
      [
        "\uFEFF" +
          colunasImportacao.join(";") +
          "\r\n2026-12-10;12345;54321;Viagem;Rodoviário;AM;PA>SP;ZAZ LOGÍSTICA E - MANAUS;;;;;;;;Pendente\r\n",
      ],
      { type: "text/csv;charset=utf-8" },
    );
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u;
    a.download = "modelo-viagens.csv";
    a.click();
    URL.revokeObjectURL(u);
  }
  async function ler(file: File) {
    setErro("");
    setLinhas([]);
    setProgresso(0);
    if (file.size > 1_000_000) {
      setErro("Use um CSV de até 1 MB.");
      return;
    }
    setBusy(true);
    try {
      const atuais = await listViagens();
      const rows = prepararImportacao(lerCsv(await file.text()), atuais);
      if (!rows.length) throw new Error("O arquivo não contém viagens.");
      setLinhas(rows);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function importar() {
    setBusy(true);
    setErro("");
    let feitos = progresso;
    try {
      for (let i = 0; i < linhas.length; i += 20) {
        const lote = linhas.slice(i, i + 20);
        const r = await fetch("/api/viagens/importacao", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ viagens: lote.map((l) => l.form) }),
        });
        const data = await r.json();
        if (!r.ok) throw new Error(data.erro);
        feitos += data.importadas;
        setProgresso(feitos);
      }
      setLinhas([]);
      if (input.current) input.current.value = "";
    } catch (e) {
      setLinhas((atual) => atual.slice(feitos - progresso));
      setErro(
        `${(e as Error).message} ${feitos} viagens salvas nesta importação. O restante permanece na prévia.`,
      );
    } finally {
      await qc.invalidateQueries({ queryKey: ["viagens"] });
      setBusy(false);
    }
  }
  return (
    <>
      <Button variant="outline" onClick={() => setAberto(true)}>
        Importar planilha
      </Button>
      <Dialog
        open={aberto}
        onOpenChange={(v) => {
          if (!busy) setAberto(v);
        }}
      >
        <DialogContent
          className="max-h-[90dvh] overflow-y-auto sm:max-w-4xl"
          onInteractOutside={(e) => {
            if (busy) e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            if (busy) e.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>Importar viagens</DialogTitle>
            <DialogDescription>
              CSV UTF-8 do Excel ou Google Planilhas. Até 200 viagens por arquivo, em lotes de 20.
              Cadastros existentes são preservados. Nenhuma linha é salva antes da confirmação.
            </DialogDescription>
          </DialogHeader>
          <Button variant="outline" disabled={busy} onClick={modelo}>
            Baixar modelo CSV
          </Button>
          <label className="text-sm">
            Planilha CSV
            <input
              ref={input}
              className="mt-2 block w-full rounded border p-3"
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void ler(f);
              }}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Datas: AAAA-MM-DD ou DD/MM/AAAA. Trecho: UFs separadas por &gt;. Campos opcionais podem
            ficar vazios. Tipo MC, modal e status CIOT devem usar as opções do sistema. Importação
            disponível somente para administradores.
          </p>
          {erro && (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          )}
          {progresso > 0 && <p role="status">{progresso} viagens importadas.</p>}
          {linhas.length > 0 && (
            <>
              <p>
                {linhas.length} viagens na prévia · {linhas.filter((l) => l.erros.length).length}{" "}
                com erros ou duplicidades
              </p>
              <div className="max-h-72 overflow-auto rounded border">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr>
                      {["Linha", "MC", "Data", "Origem", "Validação"].map((h) => (
                        <th className="p-2" key={h}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {linhas.map((l) => (
                      <tr key={l.linha} className="border-t">
                        <td className="p-2">{l.linha}</td>
                        <td className="p-2">{l.form.mc}</td>
                        <td className="p-2">{l.form.data}</td>
                        <td className="p-2">{l.form.via_uf}</td>
                        <td className="p-2">{l.erros.join("; ") || "Pronta"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">
                Corrija os erros na planilha e selecione o arquivo novamente. Em caso de falha, os
                lotes concluídos permanecem salvos e não são reenviados.
              </p>
              <Button
                disabled={busy || linhas.some((l) => l.erros.length > 0)}
                onClick={() => void importar()}
              >
                {busy ? "Processando…" : `Confirmar importação de ${linhas.length} viagens`}
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
