import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RastreioAereo } from "./RastreioAereo";
import { emptyViagem, toRow, viagemSchema } from "@/lib/viagens";
import { viagemToForm } from "@/lib/viagens-api";
import type { Viagem } from "@/lib/viagens-api";
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
it("oferece os dois portais sem enviar o AWB por URL", async () => {
  const copiar = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText: copiar }, configurable: true });
  render(<RastreioAereo awb="957-00000123" />);
  for (const nome of ["LATAM Cargo", "Azul Logística"]) {
    const link = screen.getByRole("link", { name: new RegExp(nome) });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link.getAttribute("href")).not.toContain("00000123");
  }
  expect(copiar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Copiar código aéreo" }));
  await waitFor(() => expect(copiar).toHaveBeenCalledWith("957-00000123"));
});
it("preserva o AWB como texto no cadastro e na edição, aceitando registros antigos", () => {
  const form = viagemSchema.parse({ ...emptyViagem(), mc: "123", via_uf: "AM", modal: "Aéreo", awb: "957-00000123" });
  const row = toRow(form);
  expect(row.awb).toBe("957-00000123");
  const viagem: Viagem = { ...row, id: crypto.randomUUID(), created_at: "2026-12-11", updated_at: "2026-12-11" };
  expect(viagemToForm(viagem).awb).toBe(form.awb);
  delete viagem.awb;
  expect(viagemToForm(viagem).awb).toBe("");
  expect(viagemSchema.safeParse({ ...form, awb: undefined }).success).toBe(true);
});
