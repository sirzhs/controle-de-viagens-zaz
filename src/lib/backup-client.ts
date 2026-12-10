export type PreviaBackup = {
  criado_em: string;
  viagens: number;
  usuarios: number;
  cadastros_base?: number;
  viagens_existentes: number;
  usuarios_existentes: number;
};

async function request(path: string, body?: unknown) {
  const response = await fetch(`/api/backup${path}`, {
    cache: "no-store",
    ...(body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  if (!response.ok) {
    const erro = await response.json().catch(() => null);
    throw new Error(erro?.erro ?? "Não foi possível acessar o backup.");
  }
  return response;
}

export async function baixarBackup() {
  const response = await request("");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `backup-zaz-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function validarBackup(backup: unknown): Promise<PreviaBackup> {
  return (await request("/validar", { backup })).json();
}

export async function restaurarBackup(backup: unknown, substituir: boolean) {
  await request("/restaurar", { backup, substituir, confirmar: true });
}

export async function zerarDados(confirmar: string) {
  await request("/zerar", { confirmar });
}
