import { useState, type FormEvent } from "react";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { acesso, AcessoContext } from "@/lib/acesso-client";

export const Route = createFileRoute("/_authenticated")({ component: Layout });

function Layout() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["acesso"], queryFn: () => acesso(), retry: false, refetchInterval: 30_000 });
  const role = query.data?.papel;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [configured, setConfigured] = useState(false);

  async function changeSession(action: () => ReturnType<typeof acesso>) {
    setPending(true);
    setError("");
    try {
      const result = await action();
      await qc.cancelQueries({ queryKey: ["acesso"] });
      for (const key of ["viagens", "usuarios"]) {
        await qc.cancelQueries({ queryKey: [key] });
        qc.removeQueries({ queryKey: [key] });
      }
      qc.setQueryData(["acesso"], result);
      if (result.configurado) setConfigured(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível verificar o acesso.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b bg-primary text-primary-foreground">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Link to="/viagens" className="flex min-w-0 items-center gap-2 font-semibold">
            <Truck className="size-5 shrink-0" aria-hidden /> <span className="truncate">Controle de Viagens</span>
          </Link>
          {role && (
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {role === "admin" && <Link to="/usuarios" className="text-sm font-medium">Usuários</Link>}
              {role === "admin" && <Link to="/backup" className="text-sm font-medium">Backup</Link>}
              <span className="hidden text-xs sm:inline">{role === "admin" ? "Administração" : "Equipe"}</span>
              <Button type="button" variant="secondary" size="sm" disabled={pending}
                onClick={() => changeSession(() => acesso("DELETE"))}>Sair</Button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-5">
        {(error || query.isError) && <p role="alert" className="mb-3 text-sm text-destructive">
          {error || query.error?.message}
        </p>}
        {configured && <p role="status" className="mb-3 rounded-md border bg-card p-3 text-sm">
          Senha configurada. Entre novamente com a senha nova.
        </p>}
        {query.isPending ? <p role="status">Verificando acesso…</p> : query.isError ?
          <Button type="button" variant="outline" onClick={() => query.refetch()}>Tentar novamente</Button> : role ?
          <AcessoContext.Provider value={{ papel: role, permissoes: query.data?.permissoes ?? [] }}>
            {query.data?.podeConfigurar && <ConfigurarAcesso busy={pending}
              submit={(admin) => changeSession(() => acesso("POST", { admin }, true))} />}
            <Outlet />
          </AcessoContext.Provider> :
          <Entrar busy={pending} submit={(documento, senha) => changeSession(() => acesso("POST", { documento, senha }))} />}
      </main>
    </div>
  );
}

function Entrar({ busy, submit }: {
  busy: boolean;
  submit: (documento: string, senha: string) => Promise<void>;
}) {
  const [documento, setDocumento] = useState("");
  const [senha, setSenha] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submit(documento, senha);
    setSenha("");
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto mt-10 max-w-sm space-y-4 rounded-lg border bg-card p-6">
      <h1 className="text-xl font-semibold">Entrar no Controle de Viagens</h1>
      <p className="text-sm text-muted-foreground">Administração pelo CNPJ da ZAZ. Equipe pelo CPF ou CNPJ cadastrado.</p>
      <div>
        <label htmlFor="acesso-documento" className="text-sm font-medium">CPF ou CNPJ</label>
        <Input id="acesso-documento" className="mt-1" autoComplete="username" autoCapitalize="characters" required
          value={documento} onChange={(event) => setDocumento(event.target.value.toUpperCase().replace(/[^A-Z0-9./-]/g, ""))} maxLength={18} />
      </div>
      <div>
        <label htmlFor="acesso-senha" className="text-sm font-medium">Senha</label>
        <Input id="acesso-senha" className="mt-1" type="password" autoComplete="current-password" required
          maxLength={128} value={senha} onChange={(event) => setSenha(event.target.value)} />
      </div>
      <Button type="submit" className="w-full" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</Button>
    </form>
  );
}


function ConfigurarAcesso({ busy, submit }: {
  busy: boolean;
  submit: (admin: string) => Promise<void>;
}) {
  const [admin, setAdmin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [show, setShow] = useState(false);
  const confirmed = admin === confirmation;

  return (
    <details className="mb-5 rounded-lg border bg-card p-4">
      <summary className="cursor-pointer font-semibold">Configurar acesso direto</summary>
      <form className="mt-3 space-y-3" onSubmit={(event) => {
        event.preventDefault();
        if (confirmed) void submit(admin);
      }}>
        <p className="text-sm text-muted-foreground">
          A senha deve ter pelo menos 14 caracteres, com letras e números ou símbolos.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { id: "nova-admin", label: "Nova senha de administração", value: admin, set: setAdmin },
            { id: "confirma-admin", label: "Confirme a senha de administração", value: confirmation, set: setConfirmation },
          ].map((field) => <div key={field.id}>
            <label htmlFor={field.id} className="text-sm font-medium">{field.label}</label>
            <Input id={field.id} type={show ? "text" : "password"} value={field.value}
              onChange={(event) => field.set(event.target.value)} autoComplete="new-password"
              minLength={14} maxLength={128} required />
          </div>)}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={show} onChange={(event) => setShow(event.target.checked)} /> Mostrar senha
        </label>
        <Button type="submit" disabled={busy || !confirmed}>
          {busy ? "Salvando…" : "Salvar senha"}
        </Button>
      </form>
    </details>
  );
}
