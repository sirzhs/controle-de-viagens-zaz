import { cadastrosBaseApi } from "./cadastros-base-store";
// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import { backupApi } from "./backup-store";
import { emptyViagem, toRow, viagemSchema } from "./viagens";
import type { ViagensDb } from "./viagens-store";

const databases: DatabaseSync[] = [];
const id = crypto.randomUUID();
const now = "2026-11-10T12:00:00Z";
const doc = "52998224725";

afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

function setup() {
  const sql = new DatabaseSync(":memory:");
  databases.push(sql);
  for (const name of ["0000_viagens", "0001_login", "0003_compartilhamentos", "0004_equipe"]) {
    sql.exec(readFileSync(new URL(`../../drizzle/${name}.sql`, import.meta.url), "utf8"));
  }
  const db: ViagensDb = {
    async all<T>(query: string, ...args: string[]) {
      return sql.prepare(query).all(...args) as T[];
    },
    async run(query, ...args) {
      return Number(sql.prepare(query).run(...args).changes);
    },
    async batch(operations) {
      sql.exec("BEGIN IMMEDIATE");
      try {
        for (const operation of operations) sql.prepare(operation.sql).run(...operation.values);
        sql.exec("COMMIT");
      } catch (error) {
        sql.exec("ROLLBACK");
        throw error;
      }
    },
  };
  const call = (path = "", input?: unknown, admin = true) =>
    backupApi(
      new Request("https://test.invalid/api/backup" + path, {
        ...(input === undefined
          ? {}
          : {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(input),
            }),
      }),
      db,
      "viagens",
      admin,
      "15597216000234",
      "equipe",
    );
  return { db, sql, call };
}

async function sampleBackup() {
  const source = setup();
  const registro = {
    ...toRow(
      viagemSchema.parse({
        ...emptyViagem(),
        data: "2026-11-10",
        mc: "000001",
        planejamento: { inicio: "2026-11-10", fim: "2026-11-12" },
        etapas: [{ modal: "Aquaviário", origem: "Manaus", destino: "Belém", responsavel: "Operação", prevista_inicio: "2026-11-10", prevista_fim: "2026-11-12", inicio: "2026-11-10", fim: "" }],
        documentos: [{ tipo: "MDF", nome: "Manifesto", url: "https://example.com/mdf.pdf" }],
        via_uf: "AM",
        motorista_cpf: doc,
        prazo_dias: 3,
        status_viagem: "Em viagem",
      }),
    ),
    ocorrencias: [{ id: crypto.randomUUID(), tipo: "Operacional", descricao: "Teste de preservação", responsavel: "Equipe", prazo: "2026-11-12", criada_em: "2026-11-10T12:00:00.000Z", criada_por: "Administração", resolucao: "", resolvida_em: null, resolvida_por: "" }],
    auditoria: [{ id: crypto.randomUUID(), em: "2026-11-10T12:00:00.000Z", ator: { id: "administracao", nome: "Administração", papel: "admin" }, acao: "Cadastro", alteracoes: [] }],
    inicio_em: "2026-11-10",
    fuso_horario: "America/Manaus",
    acompanhamento: [
      {
        id: crypto.randomUUID(),
        dia: "2026-11-10",
        registrado_em: now,
        status: "Em viagem",
        tipo: "inicio",
        observacao: "Registro original",
        prazo_dias: 3,
      },
    ],
  };
  await source.db.run(
    "INSERT INTO viagens VALUES (?, ?, ?, ?, ?, ?)",
    id,
    "viagens",
    registro.data,
    JSON.stringify(registro),
    now,
    now,
  );
  await source.db.run(
    "INSERT INTO viagem_usuarios VALUES (?, ?, ?, 1, ?, ?, ?)",
    "equipe",
    doc,
    "Usuário de teste",
    '["visualizar"]',
    "hash-da-senha",
    crypto.randomUUID(),
  );
  const response = await source.call();
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("Content-Disposition")).toContain("attachment");
  const backup = await response.json();
  expect(backup.viagens[0].registro).toEqual(registro);
  expect(backup.usuarios).toEqual([
    { documento: doc, nome: "Usuário de teste", permissoes: ["visualizar"] },
  ]);
  expect(JSON.stringify(backup)).not.toContain("hash-da-senha");
  return backup;
}

it("restaura a viagem com histórico e CPF, preserva registros por padrão e exige confirmação", async () => {
  const backup = await sampleBackup();
  const target = setup();
  expect((await target.call("", undefined, false)).status).toBe(403);
  expect(
    (await target.call("/restaurar", { backup, confirmar: true, substituir: false }, false)).status,
  ).toBe(403);
  const preview = await (await target.call("/validar", { backup })).json();
  expect(preview).toMatchObject({
    viagens: 1,
    viagens_existentes: 0,
    usuarios: 1,
    usuarios_existentes: 0,
  });
  expect((await target.call("/restaurar", { backup, substituir: false })).status).toBe(400);
  expect(await target.db.all("SELECT id FROM viagens")).toEqual([]);
  const restore = { backup, confirmar: true, substituir: false };
  expect((await target.call("/restaurar", restore)).status).toBe(200);
  const [restored] = await target.db.all<{ registro: string }>(
    "SELECT registro FROM viagens WHERE id = ?",
    id,
  );
  expect(JSON.parse(restored!.registro)).toEqual(backup.viagens[0].registro);
  expect(await target.db.all("SELECT ativo, senha_hash FROM viagem_usuarios")).toEqual([
    { ativo: 0, senha_hash: null },
  ]);
  await target.db.run("UPDATE viagens SET registro = json_set(registro, '$.mc', 'atual')");
  await target.db.run("UPDATE viagem_usuarios SET ativo = 1, senha_hash = 'senha-atual'");
  expect((await target.call("/restaurar", restore)).status).toBe(200);
  expect(await target.db.all("SELECT json_extract(registro, '$.mc') AS mc FROM viagens")).toEqual([
    { mc: "atual" },
  ]);
  expect(await target.db.all("SELECT ativo, senha_hash FROM viagem_usuarios")).toEqual([
    { ativo: 1, senha_hash: "senha-atual" },
  ]);
  expect((await target.call("/restaurar", { ...restore, substituir: true })).status).toBe(200);
  expect(await target.db.all("SELECT json_extract(registro, '$.mc') AS mc FROM viagens")).toEqual([
    { mc: "000001" },
  ]);
  expect(await target.db.all("SELECT ativo, senha_hash FROM viagem_usuarios")).toEqual([
    { ativo: 0, senha_hash: null },
  ]);
});

it("rejeita arquivos inválidos e não grava uma restauração parcial", async () => {
  const backup = await sampleBackup();
  const target = setup();
  expect(
    (
      await target.call("/validar", {
        backup: { ...backup, viagens: [...backup.viagens, ...backup.viagens] },
      })
    ).status,
  ).toBe(400);
  expect((await target.call("/validar", { backup: { ...backup, versao: 99 } })).status).toBe(400);
  target.sql.exec(`CREATE TRIGGER erro_de_teste BEFORE INSERT ON viagem_usuarios
    BEGIN SELECT RAISE(ABORT, 'erro simulado'); END`);
  expect(
    (await target.call("/restaurar", { backup, substituir: false, confirmar: true })).status,
  ).toBe(500);
  expect(await target.db.all("SELECT id FROM viagens")).toEqual([]);
  expect(await target.db.all("SELECT documento FROM viagem_usuarios")).toEqual([]);
});

it("apaga viagens e compartilhamentos com confirmação administrativa e preserva usuários e sessões", async () => {
  const backup = await sampleBackup();
  const target = setup();
  expect((await target.call("/restaurar", { backup, substituir: false, confirmar: true })).status).toBe(200);
  await target.db.run("INSERT INTO viagem_sessions VALUES ('admin-token', 'equipe', 'admin', 9999999999999)");
  await target.db.run("INSERT INTO viagem_equipe_sessoes VALUES ('equipe-token', 'equipe', ?, 'v1', 9999999999999)", doc);
  await target.db.run("INSERT INTO viagem_compartilhamentos VALUES (?, 'link-token', '2099-01-01')", id);
  await target.db.run("INSERT INTO viagens SELECT 'outra-viagem', 'outro', data, registro, created_at, updated_at FROM viagens LIMIT 1");
  expect((await target.call("/zerar", { confirmar: "APAGAR VIAGENS" }, false)).status).toBe(403);
  expect((await target.call("/zerar", { confirmar: true })).status).toBe(400);
  expect(await target.db.all("SELECT id FROM viagens WHERE owner_id = 'viagens'")).toHaveLength(1);
  const foreign = new Request("https://test.invalid/api/backup/zerar", {
    method: "POST", headers: { Origin: "https://outro.invalid", "Content-Type": "application/json" },
    body: JSON.stringify({ confirmar: "APAGAR VIAGENS" }),
  });
  expect((await backupApi(foreign, target.db, "viagens", true, "admin", "equipe")).status).toBe(403);
  expect((await target.call("/zerar", { confirmar: "APAGAR VIAGENS" })).status).toBe(200);
  expect(await target.db.all("SELECT * FROM viagem_compartilhamentos")).toHaveLength(0);
  expect(await target.db.all("SELECT documento FROM viagem_usuarios")).toEqual([{ documento: doc }]);
  expect(await target.db.all("SELECT token_hash FROM viagem_equipe_sessoes")).toEqual([{ token_hash: "equipe-token" }]);
  expect(await target.db.all("SELECT token_hash FROM viagem_sessions")).toEqual([{ token_hash: "admin-token" }]);
  expect(await target.db.all("SELECT id FROM viagens")).toEqual([{ id: "outra-viagem" }]);
  expect((await target.call("/zerar", { confirmar: "APAGAR VIAGENS" })).status).toBe(200);
});

it("reverte toda a exclusão quando uma operação falha", async () => {
  const backup = await sampleBackup();
  const target = setup();
  await target.call("/restaurar", { backup, substituir: false, confirmar: true });
  await target.db.run("INSERT INTO viagem_compartilhamentos VALUES (?, 'link-token', '2099-01-01')", id);
  target.sql.exec("CREATE TRIGGER impedir_exclusao BEFORE DELETE ON viagens BEGIN SELECT RAISE(ABORT, 'falha de teste'); END");
  expect((await target.call("/zerar", { confirmar: "APAGAR VIAGENS" })).status).toBe(500);
  expect(await target.db.all("SELECT id FROM viagens")).toHaveLength(1);
  expect(await target.db.all("SELECT documento FROM viagem_usuarios")).toHaveLength(1);
  expect(await target.db.all("SELECT token_hash FROM viagem_compartilhamentos")).toEqual([{ token_hash: "link-token" }]);
});


it("inclui cadastros independentes no backup, remapeia referências e preserva o banco ao zerar viagens", async () => {
  const source = setup();
  const dados = {tipo:"motorista",nome:"Pessoa de teste",cpf:doc,vinculo:"Da casa"};
  const criar = (db:ViagensDb) => cadastrosBaseApi(new Request("https://test.invalid/api/cadastros-base",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(dados)}),db,"viagens",true,[]);
  const origem = await (await criar(source.db)).json();
  const registro=toRow(viagemSchema.parse({...emptyViagem(),via_uf:"AM",mc:"555",motorista_cadastro_id:origem.id,motorista_nome:dados.nome,motorista_cpf:doc}));
  await source.db.run("INSERT INTO viagens VALUES(?,?,?,?,?,?)",crypto.randomUUID(),"viagens",registro.data,JSON.stringify(registro),now,now);
  const backup = await (await source.call()).json();expect(backup.cadastros_base).toHaveLength(1);
  const target=setup();const destino=await (await criar(target.db)).json();
  expect((await target.call("/restaurar",{backup,confirmar:true,substituir:false})).status).toBe(200);
  const rows=await target.db.all<{registro:string}>("SELECT registro FROM viagens");expect(JSON.parse(rows[0]!.registro).motorista_cadastro_id).toBe(destino.id);
  expect((await target.call("/zerar",{confirmar:"APAGAR VIAGENS"})).status).toBe(200);
  expect(await target.db.all("SELECT id FROM viagens")).toEqual([]);
  expect(await target.db.all("SELECT id FROM viagem_cadastros_base")).toHaveLength(1);
});
