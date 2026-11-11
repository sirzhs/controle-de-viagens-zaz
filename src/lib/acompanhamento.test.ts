// @vitest-environment node

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";
import { andamento, dataValida, diaDaViagem } from "./acompanhamento";
import { aplicarAcompanhamento, type RegistroAcompanhado } from "./acompanhamento-store";
import { fusoDaOrigem, hojeNoFuso } from "./fusos";
import { emptyViagem } from "./viagens";
import { viagensApi, type ViagensDb } from "./viagens-store";

describe("prazo e dias da viagem", () => {
  it("respeita a data local nos quatro fusos brasileiros", () => {
    const now = new Date("2026-11-11T03:30:00Z");
    expect(hojeNoFuso("America/Sao_Paulo", now)).toBe("2026-11-11");
    expect(hojeNoFuso("America/Manaus", now)).toBe("2026-11-10");
    expect(hojeNoFuso("America/Rio_Branco", now)).toBe("2026-11-10");
    expect(hojeNoFuso("America/Noronha", now)).toBe("2026-11-11");
    expect(fusoDaOrigem("MS")).toBe("America/Campo_Grande");
    const viagem = { status_viagem: "Em viagem", inicio_em: "2026-11-10", prazo_dias: 1 };
    expect(andamento({ ...viagem, via_uf: "SP" }, now).situacao).toBe("atrasada");
    expect(andamento({ ...viagem, via_uf: "AM" }, now).situacao).toBe("no_prazo");
    expect(
      andamento({ ...viagem, via_uf: "PE", fuso_horario: "America/Noronha" }, now).situacao,
    ).toBe("atrasada");
  });

  it("conta o início como dia 1 e só atrasa após o fim do prazo", () => {
    const v = { status_viagem: "Em viagem", inicio_em: "2026-01-31", prazo_dias: 3 };
    expect(andamento(v, "2026-01-31")).toMatchObject({
      dias: 1,
      previsao: "2026-02-02",
      restante: 2,
      atraso: 0,
    });
    expect(andamento(v, "2026-02-02")).toMatchObject({ dias: 3, restante: 0, atraso: 0 });
    expect(andamento(v, "2026-02-03")).toMatchObject({ dias: 4, atraso: 1, situacao: "atrasada" });
    expect(dataValida("2026-02-30")).toBe(false);
    expect(dataValida("2028-02-29")).toBe(true);
  });

  it("interrompe o contador na conclusão e mantém o atraso histórico", () => {
    const v = {
      status_viagem: "Finalizado",
      inicio_em: "2026-01-31",
      conclusao_em: "2026-02-03",
      prazo_dias: 3,
    };
    expect(andamento(v, "2027-11-10")).toMatchObject({
      dias: 4,
      atraso: 1,
      finalizada: true,
      situacao: "finalizada",
    });
    expect(andamento({ status_viagem: "Finalizado" }).dias).toBeNull();
    expect(andamento({ status_viagem: "Aguardando" }).situacao).toBe("aguardando");
  });

  it("preserva observações, altera o prazo, conclui e reabre com motivo", () => {
    const now = new Date("2026-11-10T18:00:00Z");
    const initial: RegistroAcompanhado = {
      status_viagem: "Aguardando",
      prazo_dias: 3,
      via_uf: "AC",
    };
    const started = aplicarAcompanhamento(
      initial,
      { acao: "iniciar", data_inicio: "2026-11-09" },
      true,
      now,
    );
    expect(started).toMatchObject({
      inicio_em: "2026-11-09",
      fuso_horario: "America/Rio_Branco",
      status_viagem: "Em viagem",
    });
    const id = crypto.randomUUID();
    const updated = aplicarAcompanhamento(
      started,
      { observacao: "Chegou à base.", operacao_id: id },
      false,
      now,
    );
    expect(
      aplicarAcompanhamento(updated, { observacao: "Chegou à base.", operacao_id: id }, false, now),
    ).toBe(updated);
    expect(diaDaViagem(updated, "2026-11-09")).toBe("Em viagem");
    const extended = aplicarAcompanhamento(updated, { acao: "prazo", prazo_dias: 5 }, true, now);
    const finished = aplicarAcompanhamento(extended, { status_viagem: "Finalizado" }, false, now);
    expect(finished.conclusao_em).toBe("2026-11-10");
    expect(() =>
      aplicarAcompanhamento(finished, { status_viagem: "Em viagem" }, true, now),
    ).toThrow(/reabertura/);
    expect(() => aplicarAcompanhamento(finished, { acao: "reabrir" }, true, now)).toThrow(/motivo/);
    const reopened = aplicarAcompanhamento(
      finished,
      { acao: "reabrir", observacao: "Retomar a entrega" },
      true,
      now,
    );
    expect(reopened).toMatchObject({
      status_viagem: "Em viagem",
      conclusao_em: null,
      inicio_em: "2026-11-09",
    });
    expect(reopened.acompanhamento).toHaveLength(5);
  });

  it("rejeita início futuro e alterações administrativas pela equipe", () => {
    const now = new Date("2026-11-10T18:00:00Z");
    const v: RegistroAcompanhado = { status_viagem: "Aguardando", prazo_dias: 2, via_uf: "SP" };
    expect(() =>
      aplicarAcompanhamento(v, { acao: "iniciar", data_inicio: "2026-11-11" }, true, now),
    ).toThrow(/futuro/);
    expect(() => aplicarAcompanhamento(v, { acao: "prazo", prazo_dias: 5 }, false, now)).toThrow(
      /administração/,
    );
    expect(() =>
      aplicarAcompanhamento(v, { acao: "iniciar", data_inicio: "2026-11-09" }, false, now),
    ).toThrow(/administração/);
    expect(() =>
      aplicarAcompanhamento({ status_viagem: "Aguardando" }, { acao: "iniciar" }, false, now),
    ).toThrow(/prazo/);
  });
});

describe("persistência do acompanhamento", () => {
  it("protege permissões, histórico, repetição e gravações concorrentes nos três modais", async () => {
    const sqlite = new DatabaseSync(":memory:");
    sqlite.exec(readFileSync(new URL("../../drizzle/0000_viagens.sql", import.meta.url), "utf8"));
    const db: ViagensDb = {
      async all<T>(sql: string, ...args: string[]) {
        return sqlite.prepare(sql).all(...args) as T[];
      },
      async run(sql, ...args) {
        return Number(sqlite.prepare(sql).run(...args).changes);
      },
    };
    const call = (path: string, method = "GET", body?: unknown, admin = true, allowed = true) =>
      viagensApi(
        new Request("https://test.invalid/api/viagens" + path, {
          method,
          ...(body === undefined
            ? {}
            : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
        }),
        db,
        "test-owner",
        admin,
        allowed ? ["visualizar", "atualizar_status", "cadastrar"] : [],
      );
    try {
      for (const modal of ["Rodoviário", "Aquaviário", "Aéreo"] as const) {
        const form = { ...emptyViagem(), mc: modal, via_uf: "SP", modal, prazo_dias: 2 };
        const created = await call("", "POST", form);
        expect(created.status).toBe(201);
        const { id } = await created.json();
        expect((await call("/" + id, "PATCH", { acao: "iniciar" }, false, false)).status).toBe(403);
        expect(
          (await call("/" + id, "PATCH", { acao: "prazo", prazo_dias: 3 }, false)).status,
        ).toBe(403);
        const operacao_id = crypto.randomUUID();
        expect(
          (await call("/" + id, "PATCH", { acao: "iniciar", operacao_id }, false)).status,
        ).toBe(200);
        expect(
          (await call("/" + id, "PATCH", { acao: "iniciar", operacao_id }, false)).status,
        ).toBe(200);
        const started = await (await call("/" + id)).json();
        expect(started.acompanhamento).toHaveLength(1);
        expect(started).toMatchObject({
          status_viagem: "Em viagem",
          prazo_dias: 2,
          fuso_horario: "America/Sao_Paulo",
        });
        const race = await Promise.all([
          call("/" + id, "PATCH", { observacao: "Atualização A" }, false),
          call("/" + id, "PATCH", { observacao: "Atualização B" }, false),
        ]);
        expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
        const current = await (await call("/" + id)).json();
        expect(current.acompanhamento).toHaveLength(2);
        const { prazo_dias, fuso_horario, ...legacyForm } = { ...form, status_viagem: "Em viagem" };
        expect((await call("/" + id, "PUT", { ...legacyForm, base: "Base nova" })).status).toBe(
          200,
        );
        const edited = await (await call("/" + id)).json();
        expect(edited.acompanhamento).toHaveLength(2);
        expect(edited.prazo_dias).toBe(2);
        expect(
          (
            await call("/" + id, "PUT", {
              ...form,
              status_viagem: "Em viagem",
              fuso_horario: "America/Manaus",
            })
          ).status,
        ).toBe(400);
        expect((await call("/" + id, "PUT", { ...form, versao: "versão antiga" })).status).toBe(
          409,
        );
        const observacao = "Atraso informado pela operação";
        expect((await call("/" + id, "PATCH", { status_viagem: "Atrasada", observacao }, false)).status).toBe(200);
        const delayed = await (await call("/" + id)).json();
        expect(delayed).toMatchObject({ status_viagem: "Atrasada", inicio_em: started.inicio_em, prazo_dias: 2 });
        expect(delayed.acompanhamento.at(-1)).toMatchObject({ status: "Atrasada", observacao });
        expect(andamento(delayed, started.inicio_em)).toMatchObject({ situacao: "atrasada", atraso: 0 });
        expect((await call("/" + id, "PATCH", { status_viagem: "Finalizado" }, false)).status).toBe(
          200,
        );
        const finished = await (await call("/" + id)).json();
        expect(finished.conclusao_em).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(
          (await call("/" + id, "PATCH", { acao: "reabrir", observacao: "Motivo" }, false)).status,
        ).toBe(403);
        expect(
          (await call("/" + id, "PATCH", { acao: "reabrir", observacao: "Motivo" })).status,
        ).toBe(200);
      }
      const list = await (await call("")).json();
      expect(list).toHaveLength(3);
      expect(
        list.every((row: Record<string, unknown>) => row["acompanhamento"] === undefined),
      ).toBe(true);
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-11-11T03:30:00Z")); // Dia 10 em Manaus.
      const form = {
        ...emptyViagem(), data: "2026-11-08", mc: "RETROATIVA", via_uf: "AM",
        status_viagem: "Em viagem", prazo_dias: 2,
      };
      expect((await call("", "POST", { ...form, data: "2026-11-11" }, false)).status).toBe(400);
      const retroativa = await call("", "POST", form, false);
      expect(retroativa.status).toBe(201);
      const { id } = await retroativa.json();
      const path = "/" + id;
      const anterior = await (await call(path)).json();
      expect(anterior).toMatchObject({
        inicio_em: "2026-11-08", created_at: "2026-11-11T03:30:00.000Z",
        acompanhamento: [{ tipo: "inicio", dia: "2026-11-08", registrado_em: "2026-11-11T03:30:00.000Z" }],
      });
      expect(andamento(anterior)).toMatchObject({ dias: 3, atraso: 1, situacao: "atrasada" });
      const ajuste = { acao: "corrigir_inicio", data_inicio: "2026-11-07", observacao: "Conferido no embarque." };
      expect((await call(path, "PATCH", ajuste, false)).status).toBe(403);
      expect((await call(path, "PATCH", { ...ajuste, observacao: "" })).status).toBe(400);
      expect((await call(path, "PATCH", ajuste)).status).toBe(200);
      const corrigida = await (await call(path)).json();
      expect(corrigida.created_at).toBe(anterior.created_at);
      expect(corrigida.acompanhamento[0]).toEqual(anterior.acompanhamento[0]);
      expect(corrigida.acompanhamento.at(-1)).toMatchObject({
        tipo: "correcao_inicio", dia: "2026-11-10", inicio_anterior: "2026-11-08", inicio_corrigido: "2026-11-07",
      });
      expect(andamento(corrigida)).toMatchObject({ dias: 4, atraso: 2 });
    } finally {
      vi.useRealTimers();
      sqlite.close();
    }
  });
});
