import { describe, expect, it } from "vitest";
import {
  addUf, emptyViagem, formatCpf, formatDateBR, isValidCpf, maskCpfForList, moveUf,
  normalizePlaca, temDoisDocumentos, toRow, validarDocumentosDuplos, viagemSchema,
} from "./viagens";

describe("regras de viagem", () => {
  it("valida dígitos do CPF", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("529.982.247-26")).toBe(false);
    expect(isValidCpf("111.111.111-11")).toBe(false);
  });
  it("mascara CPF", () => {
    expect(formatCpf("52998224725")).toBe("529.982.247-25");
    expect(maskCpfForList("52998224725")).toBe("***.982.247-**");
  });
  it("normaliza placas antiga e Mercosul", () => {
    expect(normalizePlaca("abc-1234")).toBe("ABC1234");
    expect(normalizePlaca("abc 1d23")).toBe("ABC1D23");
    expect(normalizePlaca("AB12345")).toBeNull();
  });
  it("exibe data civil DD/MM/AAAA sem fuso", () => {
    expect(formatDateBR("2026-01-01")).toBe("01/01/2026");
  });
  it("trecho não duplica e reordena", () => {
    expect(addUf(["PA", "AM"], "PA")).toEqual(["PA", "AM"]);
    expect(moveUf(["PA", "AM", "RR"], 2, -1)).toEqual(["PA", "RR", "AM"]);
  });
  it("status inicial é Aguardando e preserva zeros à esquerda", () => {
    const f = { ...emptyViagem(), mc: "000123", via_uf: "AM" as const, trecho: ["PA" as const] };
    expect(f.status_viagem).toBe("Aguardando");
    const row = toRow(viagemSchema.parse(f));
    expect(row.mc).toBe("000123");
  });
  it("reconhece dois números por campo e preserva os documentos no mesmo registro", () => {
    const form = { ...emptyViagem(), mc: "00123 / 54321", mdf: "00234/65432", via_uf: "AM" as const };
    const row = toRow(viagemSchema.parse(form));
    expect(temDoisDocumentos(row.mc)).toBe(true);
    expect(temDoisDocumentos(row.mdf)).toBe(true);
    expect(validarDocumentosDuplos(row)).toBeNull();
    expect(row).toMatchObject({ mc: form.mc, mdf: form.mdf });
    for (const invalido of ["12345", "12345/", "12345//54321", "12345/54321/9"]) {
      expect(temDoisDocumentos(invalido)).toBe(false);
    }
  });

  it("pede o outro par no cadastro e preserva a edição de registros anteriores", () => {
    const anterior = { mc: "12345/54321", mdf: null };
    expect(validarDocumentosDuplos(anterior)?.campo).toBe("mdf");
    expect(validarDocumentosDuplos({ mc: "12345", mdf: "23456/65432" })?.campo).toBe("mc");
    expect(validarDocumentosDuplos(anterior, anterior)).toBeNull();
    expect(validarDocumentosDuplos({ mc: "MC-123" })).toBeNull();
  });
  it("exige campos obrigatórios e rejeita UF inicial no trecho", () => {
    const r = viagemSchema.safeParse({ ...emptyViagem(), mc: "", via_uf: "AM", trecho: ["AM"] });
    expect(r.success).toBe(false);
    const paths = r.success ? [] : r.error.issues.map((i) => i.path[0]);
    expect(paths).toContain("mc");
    expect(paths).toContain("trecho");
  });
});
