import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePapel } from "@/lib/acesso-client";
import { PERMISSOES, type Permissao, type Usuario } from "@/lib/equipe";
import {
  analisarCsv,
  atualizarUsuario,
  cadastrarUsuario,
  importarUsuarios,
  listarUsuarios,
} from "@/lib/usuarios-client";

export const Route = createFileRoute("/_authenticated/usuarios")({
  head: () => ({ meta: [{ title: "Usuários · Controle de Viagens" }] }),
  component: UsuariosRoute,
});

function UsuariosRoute() {
  return usePapel() === "admin" ? (
    <PainelUsuarios />
  ) : (
    <p>
      Área exclusiva da administração.{" "}
      <Link to="/viagens" className="underline">
        Voltar às viagens
      </Link>
    </p>
  );
}

function PainelUsuarios() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["usuarios"], queryFn: listarUsuarios });
  const navigate = useNavigate();
  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["usuarios"] });
    await qc.invalidateQueries({ queryKey: ["viagens"] });
    await navigate({ to: "/viagens", replace: true, resetScroll: true });
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Usuários</h1>
        <p className="text-sm text-muted-foreground">
          Cadastre a equipe e libere as permissões de cada pessoa.
        </p>
      </div>
      <Cadastro refresh={refresh} />
      {query.isPending ? (
        <p role="status">Carregando usuários…</p>
      ) : query.isError ? (
        <p role="alert">{query.error.message}</p>
      ) : (
        <>
          <Importacao usuarios={query.data} refresh={refresh} />
          <section className="space-y-3">
            <h2 className="font-semibold">Equipe cadastrada</h2>
            {query.data.length === 0 && (
              <p className="text-sm text-muted-foreground">Nenhum usuário cadastrado.</p>
            )}
            {query.data.map((user) => (
              <EditarUsuario key={JSON.stringify(user)} user={user} refresh={refresh} />
            ))}
          </section>
        </>
      )}
    </div>
  );
}

function Cadastro({ refresh }: { refresh: () => Promise<void> }) {
  const [nome, setNome] = useState("");
  const [documento, setDocumento] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await cadastrarUsuario({ nome, documento });
      setNome("");
      setDocumento("");
      await refresh();
      toast.success("Usuário cadastrado. Abra o cadastro para configurar o acesso.");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border bg-card p-4">
      <h2 className="font-semibold">Novo usuário</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Nome
          <Input required maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <label className="text-sm">
          CPF ou CNPJ
          <Input
            required
            maxLength={18}
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
          />
        </label>
      </div>
      <Button disabled={busy}>Cadastrar usuário</Button>
    </form>
  );
}

function Importacao({ usuarios, refresh }: { usuarios: Usuario[]; refresh: () => Promise<void> }) {
  const [preview, setPreview] = useState<ReturnType<typeof analisarCsv> | null>(null);
  const [busy, setBusy] = useState(false);

  async function importar() {
    if (!preview) return;
    setBusy(true);
    try {
      const result = await importarUsuarios(preview.rows);
      setPreview(null);
      await refresh();
      toast.success(`${result.incluidos} incluídos e ${result.ignorados} ignorados no envio.`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <h2 className="font-semibold">Importar usuários</h2>
      <p className="text-sm text-muted-foreground">
        No Excel, formate a coluna de documentos como texto para preservar zeros iniciais. Salve
        como CSV UTF-8 com as colunas <code>nome</code> e <code>documento</code>. Use até 200
        usuários por arquivo.
      </p>
      <Input
        type="file"
        aria-label="Arquivo CSV de usuários"
        accept=".csv,text/csv"
        disabled={busy}
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          setPreview(null);
          if (!file) return;
          if (file.size > 60_000) {
            toast.error("O arquivo excede 60 KB.");
            return;
          }
          setBusy(true);
          try {
            setPreview(analisarCsv(await file.text(), usuarios));
          } catch (error) {
            toast.error((error as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
      {preview && (
        <div className="space-y-2">
          <p role="status" className="text-sm">
            {preview.rows.length} novos · {preview.ignorados} já cadastrados ou repetidos ·{" "}
            {preview.invalidas.length} linhas inválidas
          </p>
          {preview.invalidas.length > 0 && (
            <p className="text-sm text-destructive">
              Confira as linhas {preview.invalidas.join(", ")}.
            </p>
          )}
          {preview.rows.length > 0 && (
            <ul className="max-h-36 overflow-auto text-sm">
              {preview.rows.map(({ documento, nome }) => (
                <li key={documento}>
                  {nome} · {documento}
                </li>
              ))}
            </ul>
          )}
          <Button
            type="button"
            disabled={busy || preview.rows.length === 0}
            onClick={() => void importar()}
          >
            Importar registros válidos
          </Button>
        </div>
      )}
    </section>
  );
}

function EditarUsuario({ user, refresh }: { user: Usuario; refresh: () => Promise<void> }) {
  const [nome, setNome] = useState(user.nome);
  const [ativo, setAtivo] = useState(user.ativo);
  const [permissoes, setPermissoes] = useState(user.permissoes);
  const [senha, setSenha] = useState("");
  const [busy, setBusy] = useState(false);

  function toggle(perm: Permissao, checked: boolean) {
    setPermissoes((current) => {
      const selected = new Set(current);
      if (checked) selected.add(perm);
      else selected.delete(perm);
      if ((perm === "atualizar_status" || perm === "editar_rota") && checked) selected.add("visualizar");
      if (perm === "visualizar" && !checked) {
        selected.delete("atualizar_status");
        selected.delete("editar_rota");
      }
      return [...selected];
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await atualizarUsuario({
        documento: user.documento,
        nome,
        ativo,
        permissoes,
        ...(senha ? { senha } : {}),
      });
      setSenha("");
      await refresh();
      toast.success("Usuário atualizado.");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="rounded-lg border bg-card p-4">
      <summary className="cursor-pointer text-sm">
        <strong>{user.nome}</strong> · {user.documento} · {user.ativo ? "Ativo" : "Desativado"}
      </summary>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <label className="block text-sm">
          Nome
          <Input required maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <fieldset className="space-y-1">
          <legend className="mb-1 text-sm font-medium">Permissões</legend>
          {(Object.entries(PERMISSOES) as [Permissao, string][]).map(([perm, label]) => (
            <label key={perm} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={permissoes.includes(perm)}
                onChange={(e) => toggle(perm, e.target.checked)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <label className="block text-sm">
          {user.temSenha ? "Nova senha (opcional)" : "Definir senha"}
          <span className="block text-xs text-muted-foreground">Mínimo de 8 caracteres, com letras e números ou símbolos.</span>
          <Input
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required={ativo && !user.temSenha}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
          Permitir login
        </label>
        <Button disabled={busy}>Salvar usuário</Button>
      </form>
    </details>
  );
}
