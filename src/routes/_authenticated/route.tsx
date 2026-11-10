import { useState, type FormEvent } from "react";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { acesso, AcessoContext } from "@/lib/acesso-client";
import { formatCpf } from "@/lib/viagens";
import type { Papel } from "@/lib/acesso";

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
      await qc.cancelQueries({ queryKey: ["viagens"] });
      qc.removeQueries({ queryKey: ["viagens"] });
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
          <Link to="/viagens" className="flex items-center gap-2 font-semibold">
            <Truck className="size-5" aria-hidden /> Controle de Viagens
          </Link>
          {role && (
            <div className="ml-auto flex items-center gap-2">
              <span className="hidden text-xs sm:inline">{role === "admin" ? "Administração" : "Consulta"}</span>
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
          Senhas configuradas. Entre novamente com a senha nova. A etapa do ChatGPT ainda está ativa até a liberação final.
        </p>}
        {query.isPending ? <p role="status">Verificando acesso…</p> : query.isError ?
          <Button type="button" variant="outline" onClick={() => query.refetch()}>Tentar novamente</Button> : role ?
          <AcessoContext.Provider value={role}>
            {query.data?.podeConfigurar && <ConfigurarAcesso busy={pending}
              submit={(admin, consulta) => changeSession(() => acesso("POST", { admin, consulta }, true))} />}
            <Outlet />
          </AcessoContext.Provider> :
          <Entrar busy={pending} senhaConsulta={!!query.data?.senhaConsulta} submit={(cpf, senha, papel) => changeSession(() => acesso("POST", { cpf, senha, papel }))} />}
      </main>
    </div>
  );
}

function Entrar({ busy, submit, senhaConsulta }: {
  busy: boolean;
  senhaConsulta: boolean;
  submit: (cpf: string, senha: string, papel: Papel) => Promise<void>;
}) {
  const [papel, setPapel] = useState<Papel>("consulta");
  const [cpf, setCpf] = useState("");
  const [senha, setSenha] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submit(cpf, senha, papel);
    setSenha("");
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto mt-10 max-w-sm space-y-4 rounded-lg border bg-card p-6">
      <h1 className="text-xl font-semibold">Entrar no Controle de Viagens</h1>
      <p className="text-sm text-muted-foreground">Use Consulta para acompanhar viagens ou Administração para cadastrar e editar.</p>
      <div>
        <label htmlFor="papel" className="text-sm font-medium">Tipo de acesso</label>
        <select id="papel" className="mt-1 h-10 w-full rounded-md border bg-background px-3"
          value={papel} onChange={(event) => {
            setPapel(event.target.value === "admin" ? "admin" : "consulta");
            setSenha("");
          }}>
          <option value="consulta">Consulta</option>
          <option value="admin">Administração</option>
        </select>
      </div>
      <div>
        <label htmlFor="acesso-cpf" className="text-sm font-medium">CPF</label>
        <Input id="acesso-cpf" className="mt-1" autoComplete="username" inputMode="numeric" required
          value={cpf} onChange={(event) => setCpf(formatCpf(event.target.value))} placeholder="000.000.000-00" />
      </div>
      {(papel === "admin" || senhaConsulta) && <div>
        <label htmlFor="acesso-senha" className="text-sm font-medium">{papel === "admin" ? "Senha do administrador" : "Senha de consulta"}</label>
        <Input id="acesso-senha" className="mt-1" type="password" autoComplete="current-password" required
          maxLength={128} value={senha} onChange={(event) => setSenha(event.target.value)} />
      </div>}
      <Button type="submit" className="w-full" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</Button>
    </form>
  );
}


function ConfigurarAcesso({ busy, submit }: {
  busy: boolean;
  submit: (admin: string, consulta: string) => Promise<void>;
}) {
  const [admin, setAdmin] = useState("");
  const [consulta, setConsulta] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [confirmationConsulta, setConfirmationConsulta] = useState("");
  const [show, setShow] = useState(false);
  const different = admin !== consulta;
  const confirmed = admin === confirmation && consulta === confirmationConsulta;

  return (
    <details className="mb-5 rounded-lg border bg-card p-4">
      <summary className="cursor-pointer font-semibold">Configurar acesso direto</summary>
      <form className="mt-3 space-y-3" onSubmit={(event) => {
        event.preventDefault();
        if (confirmed && different) void submit(admin, consulta);
      }}>
        <p className="text-sm text-muted-foreground">
          Crie duas senhas diferentes. Cada uma deve ter pelo menos 14 caracteres, letras e números ou símbolos.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { id: "nova-admin", label: "Nova senha de administração", value: admin, set: setAdmin },
            { id: "confirma-admin", label: "Confirme a senha de administração", value: confirmation, set: setConfirmation },
            { id: "nova-consulta", label: "Nova senha de consulta", value: consulta, set: setConsulta },
            { id: "confirma-consulta", label: "Confirme a senha de consulta", value: confirmationConsulta, set: setConfirmationConsulta },
          ].map((field) => <div key={field.id}>
            <label htmlFor={field.id} className="text-sm font-medium">{field.label}</label>
            <Input id={field.id} type={show ? "text" : "password"} value={field.value}
              onChange={(event) => field.set(event.target.value)} autoComplete="new-password"
              minLength={14} maxLength={128} required />
          </div>)}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={show} onChange={(event) => setShow(event.target.checked)} /> Mostrar senhas
        </label>
        <Button type="submit" disabled={busy || !confirmed || !different}>
          {busy ? "Salvando…" : "Salvar senhas"}
        </Button>
      </form>
    </details>
  );
}
