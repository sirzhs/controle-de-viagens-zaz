import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { AndamentoViagem } from "./AndamentoViagem";

afterEach(cleanup);

it("mostra espera, andamento, atraso e conclusão no prazo da rota", () => {
  const agora = new Date("2026-11-12T02:00:00Z"); // Ainda é dia 11 em Manaus.
  const viagem = {
    modal: "Rodoviário" as const,
    via_uf: "AM",
    status_viagem: "Aguardando",
    prazo_dias: 5,
  };
  const { rerender } = render(<AndamentoViagem viagem={viagem} agora={agora} />);
  let barra = screen.getByRole("progressbar", { name: /Rodoviário/ });
  expect(barra).toHaveAttribute("aria-valuenow", "0");
  expect(barra).toHaveAttribute("aria-valuetext", "Aguardando início");

  const emViagem = { ...viagem, modal: "Aquaviário" as const, status_viagem: "Trecho-fluvial", inicio_em: "2026-11-10" };
  rerender(<AndamentoViagem viagem={emViagem} agora={agora} />);
  barra = screen.getByRole("progressbar", { name: /Aquaviário/ });
  expect(barra).toHaveAttribute("aria-valuenow", "40");
  expect(barra).toHaveAttribute("aria-valuetext", "Trecho-fluvial · Dia 2 de 5");

  rerender(<AndamentoViagem viagem={{ ...emViagem, prazo_dias: 1 }} agora={agora} />);
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "Atrasada · Dia 2 de 1");

  rerender(<AndamentoViagem viagem={{ ...emViagem, status_viagem: "Aguardando" }} agora={agora} />);
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "Aguardando · Dia 2 de 5");
  expect(screen.getByText("Aguardando").closest("div.rounded-xl")).toHaveClass("bg-amber-50");

  rerender(<AndamentoViagem viagem={{ ...emViagem, status_viagem: "Aguardando", prazo_dias: 1 }} agora={agora} />);
  expect(screen.getByText("Aguardando").closest("div.rounded-xl")).toHaveClass("bg-amber-50");
  expect(screen.getByText("1 dia de atraso")).toBeVisible();

  rerender(<AndamentoViagem viagem={{ ...emViagem, modal: "Aéreo", status_viagem: "Finalizado", conclusao_em: "2026-11-11" }} agora={agora} />);
  expect(screen.getByRole("progressbar", { name: /Aéreo/ })).toHaveAttribute("aria-valuenow", "100");

  rerender(<AndamentoViagem viagem={{ ...emViagem, prazo_dias: null }} agora={agora} />);
  expect(screen.getByRole("progressbar")).not.toHaveAttribute("aria-valuenow");
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "Trecho-fluvial · Dia 2 · Prazo ainda não informado");
});
