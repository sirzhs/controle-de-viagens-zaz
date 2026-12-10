// @vitest-environment node
import { expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { criarExcel, criarPdf } from "./viagens-export";
import { emptyViagem, toRow, viagemSchema } from "./viagens";
import type { Viagem } from "./viagens-api";

const viagem: Viagem = {
  ...toRow(viagemSchema.parse({
    ...emptyViagem(), data: "2026-11-10", mc: "000123/000456", mdf: "001234/005678",
    via_uf: "AM", trecho: ["PA"], motorista_cpf: "52998224725",
    motorista_nome: '=HYPERLINK("https://example.invalid","Abrir")',
    base: "<script>alert(1)</script>",
  })),
  id: "bff47f08-5534-4ae5-bc24-7934b7641c30",
  created_at: "2026-11-10", updated_at: "2026-11-10",
};

it("exporta as 27 colunas com filtros, zeros iniciais e textos sem fórmulas executáveis", async () => {
  const files = unzipSync(new Uint8Array(await criarExcel([viagem])));
  const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]!);
  const strings = strFromU8(files["xl/sharedStrings.xml"]!);
  expect(sheet).toContain('autoFilter ref="A1:AA2"');
  expect(sheet).toContain('state="frozen"');
  expect(sheet).toContain('r="AA2"');
  expect(sheet).not.toMatch(/<f[ >]/);
  expect(strings).toContain("000123/000456");
  expect(strings).toContain("001234/005678");
  expect(strings).toContain("HYPERLINK");
  expect(strings).toContain("&lt;script&gt;");
  expect(strings).not.toContain(viagem.motorista_cpf);
  expect(strings).toContain("***.982.247-**");
});

it("gera PDF e planilha vazia válidos sem expor o CPF completo", async () => {
  const pdf = await criarPdf([viagem]);
  expect(pdf.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  const contents = new TextDecoder().decode(pdf.output("arraybuffer"));
  expect(contents).toMatch(/^%PDF/);
  expect(contents).not.toContain(viagem.motorista_cpf);
  const empty = unzipSync(new Uint8Array(await criarExcel([])));
  expect(strFromU8(empty["xl/worksheets/sheet1.xml"]!)).toContain('autoFilter ref="A1:AA1"');
});
