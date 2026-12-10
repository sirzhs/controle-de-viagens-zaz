import type { CadastroBase, DadosCadastroBase } from "./cadastros-base";
import type { ViagemForm } from "./viagens";
async function req<T>(path = "", body?: unknown): Promise<T> {
  const r = await fetch("/api/cadastros-base" + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    ...(body
      ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : {}),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.erro ?? "Não foi possível consultar os cadastros.");
  return d;
}
export const listarCadastrosBase = () => req<CadastroBase[]>();
export const consultarCadastroBase = (id: string) =>
  req<CadastroBase | null>("/" + encodeURIComponent(id));
export const salvarCadastroBase = (dados: DadosCadastroBase) => req<{ id: string }>("", dados);
export async function guardarParticipantes(v: ViagemForm) {
  const patch: Partial<ViagemForm> = {};
  if (!v.motorista_cadastro_id && v.motorista_nome && v.motorista_cpf) {
    patch.motorista_cadastro_id = (
      await salvarCadastroBase({
        tipo: "motorista",
        nome: v.motorista_nome,
        cpf: v.motorista_cpf,
        vinculo: v.motorista_tipo || "",
      })
    ).id;
  }
  if (!v.veiculo_cadastro_id && v.placa_cavalo) {
    patch.veiculo_cadastro_id = (
      await salvarCadastroBase({
        tipo: "veiculo",
        cavalo: v.placa_cavalo,
        carreta: v.placa_carreta || "",
      })
    ).id;
  }
  return patch;
}
