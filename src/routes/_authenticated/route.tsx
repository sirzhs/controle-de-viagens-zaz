import { useState, type FormEvent } from "react";
import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Settings, DatabaseBackup, LogOut, Moon, Sun, UsersRound } from "lucide-react";
import { NavegacaoOperacaoProvider, useNavegacaoOperacao } from "@/lib/navegacao-operacao";
import { MenuOperacao } from "@/components/MenuOperacao";
import { CentralNotificacoes } from "@/components/CentralNotificacoes";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { listViagens } from "@/lib/viagens-api";
import { avisosViagem } from "@/lib/notificacoes";
import { useAgora } from "@/hooks/use-agora";
import logoZaz from "@/assets/logo-zaz.webp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { acesso, AcessoContext } from "@/lib/acesso-client";
import { aplicarTema, salvarTema } from "@/lib/tema";

export const Route = createFileRoute("/_authenticated")({ component: Layout });

function Layout() {
  return <NavegacaoOperacaoProvider><ConsoleLayout /></NavegacaoOperacaoProvider>;
}
function ConsoleLayout() {
  const navegacao = useNavegacaoOperacao()!;
  const navigate = useNavigate();
  const pathname = useRouterState({ select: s => s.location.pathname });
  const agora = useAgora();
  const [avisosAbertos, setAvisosAbertos] = useState(false);
  const [configAberta, setConfigAberta] = useState(false);
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["acesso"], queryFn: () => acesso(), retry: false, refetchInterval: 30_000 });
  const role = query.data?.papel;
  const visualizar = !!role && (role === "admin" || !!query.data?.permissoes?.includes("visualizar"));
  const viagens = useQuery({ queryKey: ["viagens"], queryFn: listViagens, enabled: visualizar, refetchInterval: 60_000 });
  const pendentes = visualizar ? (viagens.data ?? []).flatMap(v => avisosViagem(v, agora)).filter(a => !a.tratado).length : 0;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [configured, setConfigured] = useState(false);
  const [escuro, setEscuro] = useState(() => document.documentElement.classList.contains("dark"));
  const nomeTema = escuro ? "Ativar modo claro" : "Ativar modo escuro";

  function alternarTema() {
    const tema = escuro ? "claro" : "escuro";
    aplicarTema(tema);
    salvarTema(tema);
    setEscuro(tema === "escuro");
  }

  async function changeSession(action: () => ReturnType<typeof acesso>) {
    setPending(true);
    setError("");
    try {
      const result = await action();
      await qc.cancelQueries({ queryKey: ["acesso"] });
      for (const key of ["viagens", "usuarios", "cadastros", "cadastros-base"]) {
        await qc.cancelQueries({ queryKey: [key] });
        qc.removeQueries({ queryKey: [key] });
      }
      setAvisosAbertos(false);
      setConfigAberta(false);
      navegacao.selecionar("viagens");
      qc.setQueryData(["acesso"], result);
      if (result.configurado) setConfigured(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível verificar o acesso.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={role ? "console-shell min-h-screen" : "min-h-screen"}>
      <header className="console-header sticky top-0 z-30 border-b border-border bg-card text-foreground">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <Link to="/viagens" onClick={() => navegacao.selecionar("viagens")} className="flex min-w-0 items-center gap-2 rounded-md font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300">
            <img src={logoZaz} alt="" width={40} height={40} className="size-10 shrink-0 rounded-lg bg-white object-contain p-0.5" />
            <span className="truncate">Controle de Viagens <span className="text-primary">ZAZ</span></span>
          </Link>
          {visualizar && <div className="ml-auto">
            <Popover open={avisosAbertos} onOpenChange={setAvisosAbertos}>
              <PopoverTrigger asChild><Button variant="outline" size="icon" className="relative rounded-xl" aria-label={`Notificações: ${pendentes} pendentes`}>
                <Bell aria-hidden="true" />
                {pendentes > 0 && <span className="absolute -right-2 -top-2 min-w-5 rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">{pendentes > 99 ? "99+" : pendentes}</span>}
              </Button></PopoverTrigger>
              <PopoverContent align="end" className="notification-popover max-h-[75dvh] w-[min(44rem,calc(100vw-2rem))] overflow-y-auto p-0" aria-label="Notificações da operação">
                {viagens.isPending ? <p role="status" className="p-5">Carregando notificações…</p> : viagens.isError ? <div role="alert" className="space-y-3 p-5"><p>Não foi possível carregar os avisos.</p><Button onClick={() => viagens.refetch()}>Tentar novamente</Button></div> : <CentralNotificacoes viagens={viagens.data ?? []} agora={agora} onOpen={id => {
                  setAvisosAbertos(false);
                  void navigate({ to: "/viagens/$id", params: { id } });
                }} />}
              </PopoverContent>
            </Popover>
          </div>}
          {role && <nav aria-label="Menu do sistema" className="console-navigation flex flex-wrap items-center gap-1">
            <MenuOperacao modulo={pathname === "/viagens" || pathname === "/viagens/" ? navegacao.modulo : null} selecionar={modulo => {
              navegacao.selecionar(modulo);
              void navigate({ to: "/viagens" });
            }} />
            <div className="console-settings">
              <Popover open={configAberta} onOpenChange={setConfigAberta}>
                <PopoverTrigger asChild><Button variant="ghost" className="w-full justify-start gap-2" aria-label="Abrir configurações"><Settings className="size-4" aria-hidden="true" />Configurações</Button></PopoverTrigger>
                <PopoverContent align="start" className="w-64 space-y-1" aria-label="Configurações do sistema">
                  <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Configurações</p>
                  {role === "admin" && <>
                    <Button asChild variant="ghost" className="w-full justify-start"><Link to="/usuarios" onClick={() => setConfigAberta(false)}><UsersRound aria-hidden="true" />Usuários</Link></Button>
                    <Button asChild variant="ghost" className="w-full justify-start"><Link to="/backup" onClick={() => setConfigAberta(false)}><DatabaseBackup aria-hidden="true" />Backup</Link></Button>
                  </>}
                  <Button variant="ghost" className="w-full justify-start" aria-label={nomeTema} onClick={alternarTema}>
                    {escuro ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}{escuro ? "Modo claro" : "Modo escuro"}
                  </Button>
                  <div className="my-2 border-t" />
                  <Button variant="ghost" className="w-full justify-start" disabled={pending} onClick={() => changeSession(() => acesso("DELETE"))}><LogOut aria-hidden="true" />Sair</Button>
                </PopoverContent>
              </Popover>
            </div>
          </nav>}

        </div>
      </header>
      <main className="console-main mx-auto max-w-6xl px-4 py-5 sm:py-7">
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
    <form onSubmit={onSubmit} className="mx-auto mt-8 max-w-md space-y-4 rounded-2xl border bg-card p-6 shadow-sm sm:mt-12 sm:p-8">
      <img src={logoZaz} alt="ZAZ Logística" width={88} height={88} className="size-22 rounded-xl bg-white object-contain" />
      <h1 className="text-2xl font-semibold tracking-tight">Entrar no Controle de Viagens</h1>
      <p className="text-sm text-muted-foreground">Administração pelo CNPJ da ZAZ. Equipe pelo CPF ou CNPJ cadastrado.</p>
      <div>
        <label htmlFor="acesso-documento" className="text-sm font-medium">CPF ou CNPJ</label>
        <Input id="acesso-documento" className="mt-1 h-11 rounded-lg" autoComplete="username" autoCapitalize="characters" required
          value={documento} onChange={(event) => setDocumento(event.target.value.toUpperCase().replace(/[^A-Z0-9./-]/g, ""))} maxLength={18} />
      </div>
      <div>
        <label htmlFor="acesso-senha" className="text-sm font-medium">Senha</label>
        <Input id="acesso-senha" className="mt-1 h-11 rounded-lg" type="password" autoComplete="current-password" required
          maxLength={128} value={senha} onChange={(event) => setSenha(event.target.value)} />
      </div>
      <Button type="submit" className="h-11 w-full rounded-lg" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</Button>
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
          A senha deve ter pelo menos 8 caracteres, com letras e números ou símbolos.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { id: "nova-admin", label: "Nova senha de administração", value: admin, set: setAdmin },
            { id: "confirma-admin", label: "Confirme a senha de administração", value: confirmation, set: setConfirmation },
          ].map((field) => <div key={field.id}>
            <label htmlFor={field.id} className="text-sm font-medium">{field.label}</label>
            <Input id={field.id} type={show ? "text" : "password"} value={field.value}
              onChange={(event) => field.set(event.target.value)} autoComplete="new-password"
              minLength={8} maxLength={128} required />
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
