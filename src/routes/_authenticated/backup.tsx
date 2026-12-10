import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { usePapel } from "@/lib/acesso-client";
import {
  baixarBackup,
  restaurarBackup,
  validarBackup,
  zerarDados,
  type PreviaBackup,
} from "@/lib/backup-client";

export const Route = createFileRoute("/_authenticated/backup")({
  head: () => ({ meta: [{ title: "Backup · Controle de Viagens" }] }),
  component: BackupRoute,
});

function BackupRoute() {
  return usePapel() === "admin" ? <PainelBackup /> : <p>Área exclusiva da administração.</p>;
}

function PainelBackup() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [ocupado, setOcupado] = useState<"baixar" | "validar" | "restaurar" | "zerar" | null>(null);
  const [arquivo, setArquivo] = useState<{
    nome: string;
    dados: unknown;
    previa: PreviaBackup;
  } | null>(null);
  const [substituir, setSubstituir] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [confirmacaoExclusao, setConfirmacaoExclusao] = useState("");
  const [erro, setErro] = useState("");

  async function executar(acao: NonNullable<typeof ocupado>, tarefa: () => Promise<void>) {
    setOcupado(acao);
    setErro("");
    try {
      await tarefa();
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  async function ler(file: File) {
    setArquivo(null);
    setSubstituir(false);
    setConfirmar(false);
    await executar("validar", async () => {
      if (file.size > 8 * 1024 * 1024) throw new Error("Use um arquivo de backup de até 8 MB.");
      let dados: unknown;
      try {
        dados = JSON.parse(await file.text());
      } catch {
        throw new Error("Selecione um arquivo JSON de backup válido.");
      }
      const previa = await validarBackup(dados);
      setArquivo({ nome: file.name, dados, previa });
    });
  }

  async function restaurar() {
    if (!arquivo || !confirmar) return;
    await executar("restaurar", async () => {
      await restaurarBackup(arquivo.dados, substituir);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["viagens"], refetchType: "all" }),
        qc.invalidateQueries({ queryKey: ["usuarios"], refetchType: "all" }),
        qc.invalidateQueries({ queryKey: ["cadastros-base"], refetchType: "all" }),
      ]);
      await navigate({ to: "/viagens", replace: true, resetScroll: true });
      toast.success("Backup restaurado.");
    });
  }

  const previa = arquivo?.previa;

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-xl font-semibold">Backup e restauração</h1>
      <section className="space-y-3 rounded-lg border bg-card p-4">
        <h2 className="font-semibold">Baixar backup</h2>
        <p className="text-sm text-muted-foreground">
          A cópia JSON inclui todas as viagens, o histórico, os motoristas, os veículos e os cadastros da equipe. O arquivo
          contém documentos completos. Guarde em um local com acesso restrito.
        </p>
        <Button disabled={!!ocupado} onClick={() => void executar("baixar", baixarBackup)}>
          <Download className="size-4" />
          {ocupado === "baixar" ? "Preparando…" : "Baixar backup (.json)"}
        </Button>
      </section>

      <section className="space-y-3 rounded-lg border bg-card p-4">
        <h2 className="font-semibold">Restaurar backup</h2>
        <p className="text-sm text-muted-foreground">
          Selecione uma cópia para conferir os registros antes da restauração. Usuários recuperados
          precisam de uma nova senha e ativação.
        </p>
        <Input
          type="file"
          accept=".json,application/json"
          aria-label="Arquivo de backup"
          disabled={!!ocupado}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void ler(file);
          }}
        />
        {ocupado === "validar" && (
          <p role="status" className="text-sm">
            Verificando o arquivo…
          </p>
        )}
        {previa && (
          <div className="space-y-3 rounded-md border p-3 text-sm">
            <p className="break-all font-medium">{arquivo.nome}</p>
            <p>Cópia de {new Date(previa.criado_em).toLocaleString("pt-BR")}</p>
            <p>
              {previa.viagens} viagens no arquivo, {previa.viagens_existentes} já cadastradas.
            </p>
            <p>
              {previa.usuarios} usuários no arquivo, {previa.usuarios_existentes} já cadastrados.
            </p>
            <p>{previa.cadastros_base ?? 0} motoristas e conjuntos de veículos no arquivo.</p>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                disabled={!!ocupado}
                checked={substituir}
                onChange={(event) => {
                  setSubstituir(event.target.checked);
                  setConfirmar(false);
                }}
              />
              Substituir também os registros já existentes pelos dados do arquivo
            </label>
            {substituir && (
              <p className="text-sm text-destructive">
                Os dados dos registros correspondentes serão substituídos. Os usuários
                correspondentes serão desativados.
              </p>
            )}
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                disabled={!!ocupado}
                checked={confirmar}
                onChange={(event) => setConfirmar(event.target.checked)}
              />
              Confirmo a restauração
            </label>
            <Button
              type="button"
              disabled={!!ocupado || !confirmar}
              onClick={() => void restaurar()}
            >
              {ocupado === "restaurar" ? "Restaurando…" : "Restaurar backup"}
            </Button>
          </div>
        )}
      </section>
      <section className="space-y-3 rounded-lg border border-destructive bg-card p-4">
        <h2 className="font-semibold text-destructive">Apagar todas as viagens</h2>
        <p className="text-sm text-muted-foreground">
          Apaga definitivamente todas as viagens, seus históricos e os links compartilhados. Motoristas e veículos do banco de cadastros são preservados.
        </p>
        <AlertDialog onOpenChange={() => setConfirmacaoExclusao("")}>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" disabled={!!ocupado}>Apagar todas as viagens</Button>
          </AlertDialogTrigger>
          <AlertDialogContent
            onEscapeKeyDown={(event) => { if (ocupado === "zerar") event.preventDefault(); }}>
            <AlertDialogHeader>
              <AlertDialogTitle>Apagar todas as viagens?</AlertDialogTitle>
              <AlertDialogDescription>
                Esta ação é definitiva e inclui as viagens ocultas pelos filtros.
                Digite APAGAR VIAGENS e confirme para excluir todas as viagens e seus históricos.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <label htmlFor="confirmacao-exclusao" className="text-sm font-medium">Confirmação da exclusão</label>
            <Input id="confirmacao-exclusao" autoComplete="off" value={confirmacaoExclusao}
              disabled={!!ocupado} onChange={(event) => setConfirmacaoExclusao(event.target.value)} />
            {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={!!ocupado}>Cancelar</AlertDialogCancel>
              <Button variant="destructive" disabled={!!ocupado || confirmacaoExclusao !== "APAGAR VIAGENS"}
                onClick={() => void executar("zerar", async () => {
                  await zerarDados(confirmacaoExclusao);
                  await qc.cancelQueries({ queryKey: ["viagens"] });
                  qc.removeQueries({ queryKey: ["viagens"] });
                  await navigate({ to: "/viagens", replace: true, resetScroll: true });
                  toast.success("Todas as viagens foram apagadas.");
                })}>
                {ocupado === "zerar" ? "Apagando…" : "Confirmar exclusão das viagens"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </section>
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
    </div>
  );
}
