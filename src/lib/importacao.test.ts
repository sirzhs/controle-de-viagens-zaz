import { expect, it } from "vitest";
import { lerCsv, prepararImportacao } from "./importacao";
it("lê BOM, delimitadores, aspas escapadas e células multilinha", () => {
  expect(
    lerCsv('\uFEFFmc;motorista_nome\r\n123;"João; Silva"\r\n456;"Ana ""Maria""\nSobrenome"'),
  ).toEqual([
    ["mc", "motorista_nome"],
    ["123", "João; Silva"],
    ["456", 'Ana "Maria"\nSobrenome'],
  ]);
  expect(() => lerCsv('mc;data\n1;"incompleto')).toThrow(/aspas/);
});
it("valida células, datas, documentos duplos e duplicados contra arquivo e banco", () => {
  const linhas = prepararImportacao(
    lerCsv("data;mc;via_uf;mdf\n10/12/2026;123;AM;1\n2026-02-30;456/789;SP;1\n2026-12-10;123;PA;2"),
    [{ mc: " 123 " }],
  );
  expect(linhas[0]?.form.data).toBe("2026-12-10");
  expect(linhas[0]?.erros.join()).toMatch(/duplicado/);
  expect(linhas[1]?.erros.join()).toMatch(/Data inválida/);
  expect(linhas[1]?.erros.join()).toMatch(/2 MDF/);
  expect(linhas[2]?.erros.join()).toMatch(/duplicado/);
  expect(() => prepararImportacao([["MC", "surpresa"]], [])).toThrow(/Cabeçalho/);
});
it("aceita modelo CSV do Excel sem mudar status ou prazo", () => {
  const rows = prepararImportacao(
    lerCsv(
      "data;mc;mdf;tipo_mc;modal;via_uf;trecho;base;motorista_nome;motorista_cpf;placa_cavalo;placa_carreta;motorista_tipo;contrato;ciot;status_ciot\r\n2026-12-10;12345;54321;Viagem;Rodoviário;AM;PA>SP;ZAZ LOGÍSTICA E - MANAUS;;;;;;;;Pendente",
    ),
    [],
  );
  expect(rows[0]?.erros).toEqual([]);
  expect(rows[0]?.form.trecho).toEqual(["PA", "SP"]);
  expect(rows[0]?.form.status_viagem).toBe("Aguardando");
});
