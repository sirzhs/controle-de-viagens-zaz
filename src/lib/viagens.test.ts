import { describe, expect, it } from "vitest";
import {
  addUf, emptyViagem, formatCpf, formatDateBR, isValidCpf, maskCpfForList, moveUf,
  normalizePlaca, toRow, viagemSchema,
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
  it("exige campos obrigatórios e rejeita UF inicial no trecho", () => {
    const r = viagemSchema.safeParse({ ...emptyViagem(), mc: "", via_uf: "AM", trecho: ["AM"] });
    expect(r.success).toBe(false);
    const paths = r.success ? [] : r.error.issues.map((i) => i.path[0]);
    expect(paths).toContain("mc");
    expect(paths).toContain("trecho");
  });
});
