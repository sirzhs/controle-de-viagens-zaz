import { z } from "zod";
import { planejamentoSchema, etapaSchema, documentoSchema } from "./operacao.ts";
import { FUSOS_VALORES } from "./fusos.ts";

export const UFS = [
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA",
  "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO",
] as const;
export type UF = (typeof UFS)[number];

export const BASES: readonly string[] = [
  "ZAZ LOGÍSTICA E - MANAUS",
  "ZAZ TRANSPORTES E - GUARULHOS",
  "ZAZ TRANSPORTES E - JABOATAO DOS GUARARAPES",
  "ZAZ TRANSPORTES E - APARECIDA DE GOIANIA",
  "ZAZ TRANSPORTES E - ARAQUARI",
  "ZAZ TRANSPORTES E - FEIRA DE SANTANA",
  "ZAZ TRANSPORTES E - BELEM",
  "ZAZ TRANSPORTES E - PORTO VELHO",
  "ZAZ TRANSPORTES E - MACAPA",
];

export const TIPOS_MC = ["Coleta", "Viagem", "Entrega"] as const;

export function rotuloTipoMc(tipo: (typeof TIPOS_MC)[number]) {
  return tipo === "Coleta" ? "Coleta(Re-Despacho)" : tipo;
}
export const TIPOS_MOTORISTA = ["Terceiro", "Da casa"] as const;
export const STATUS_CIOT = ["Pendente", "Emitido", "Cancelado", "Não se aplica"] as const;
export const MODAIS = ["Rodoviário", "Aquaviário", "Aéreo"] as const;
export const STATUS_VIAGEM = ["Aguardando", "Em viagem", "Trecho-fluvial", "Atrasada", "Finalizado"] as const;

/** Somente dígitos. */
export const onlyDigits = (v: string) => v.replace(/\D/g, "");

/** Valida CPF pelos dígitos verificadores. */
export function isValidCpf(value: string): boolean {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

/** Aplica máscara progressiva 000.000.000-00. */
export function formatCpf(value: string): string {
  const d = onlyDigits(value).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");
}

/** CPF parcialmente oculto para listagem: ***.456.789-** */
export function maskCpfForList(value: string | null | undefined): string {
  const d = onlyDigits(value ?? "");
  if (d.length !== 11) return "—";
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
}

/** Normaliza placa: maiúsculas, sem hífen/espaço. Retorna null se inválida. Aceita ABC1234 e ABC1D23. */
export function normalizePlaca(value: string): string | null {
  const p = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(p) ? p : null;
}

/** Exibe placa: antiga como ABC-1234, Mercosul como ABC1D23. */
export function formatPlaca(value: string | null | undefined): string {
  if (!value) return "—";
  return /^[A-Z]{3}[0-9]{4}$/.test(value) ? `${value.slice(0, 3)}-${value.slice(3)}` : value;
}

/** Data civil YYYY-MM-DD -> DD/MM/AAAA, sem fuso horário. */
export function formatDateBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

/** Data civil de hoje no fuso local, como YYYY-MM-DD. */
export function todayISO(): string {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
}

/** Adiciona UF ao trecho sem duplicar. */
export function addUf<T extends string>(trecho: T[], uf: T): T[] {
  return trecho.includes(uf) ? trecho : [...trecho, uf];
}
export function moveUf<T extends string>(trecho: T[], index: number, dir: -1 | 1): T[] {
  const j = index + dir;
  if (index < 0 || index >= trecho.length || j < 0 || j >= trecho.length) return trecho;
  const next = [...trecho];
  [next[index], next[j]] = [next[j]!, next[index]!];
  return next;
}

const optText = (max: number) =>
  z.string().trim().max(max, `Máximo de ${max} caracteres`).optional().or(z.literal(""));

export const viagemSchema = z
  .object({
    motorista_cadastro_id: z.string().uuid().nullable().optional(),
    veiculo_cadastro_id: z.string().uuid().nullable().optional(),
    planejamento: planejamentoSchema.optional(),
    etapas: z.array(etapaSchema).max(12).optional(),
    documentos: z.array(documentoSchema).max(10).optional(),
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data"),
    tipo_mc: z.enum(TIPOS_MC, { error: "Selecione o tipo MC" }),
    mc: z.string().trim().min(1, "Informe o MC").max(50, "Máximo de 50 caracteres"),
    mdf: optText(50),
    awb: optText(50),
    placa_cavalo: z.string().trim().optional().or(z.literal("")),
    placa_carreta: z.string().trim().optional().or(z.literal("")),
    motorista_nome: optText(150),
    motorista_cpf: z.string().trim().optional().or(z.literal("")),
    motorista_tipo: z.enum(TIPOS_MOTORISTA).optional().or(z.literal("")),
    contrato: optText(100),
    ciot: optText(50),
    status_ciot: z.enum(STATUS_CIOT),
    modal: z.enum(MODAIS, { error: "Selecione o modal" }),
    via_uf: z.enum(UFS, { error: "Selecione a UF inicial (Via)" }),
    trecho: z.array(z.enum(UFS)).max(UFS.length - 1, "Selecione até 26 UFs no trecho"),
    fuso_horario: z.enum(FUSOS_VALORES).optional().or(z.literal("")),
    prazo_dias: z.number().int().min(1, "Informe ao menos 1 dia").max(730, "Use até 730 dias").nullable().optional(),
    status_viagem: z.enum(STATUS_VIAGEM, { error: "Selecione o status" }),
    balsa_empurrador: optText(150),
    capitao_nome: optText(150),
    porto: optText(150),
    base: optText(150),
  })
  .superRefine((v, ctx) => {
    if (v.motorista_cpf && !isValidCpf(v.motorista_cpf))
      ctx.addIssue({ code: "custom", path: ["motorista_cpf"], message: "CPF inválido" });
    if (v.placa_cavalo && !normalizePlaca(v.placa_cavalo))
      ctx.addIssue({ code: "custom", path: ["placa_cavalo"], message: "Placa inválida (ABC-1234 ou ABC1D23)" });
    if (v.placa_carreta && !normalizePlaca(v.placa_carreta))
      ctx.addIssue({ code: "custom", path: ["placa_carreta"], message: "Placa inválida (ABC-1234 ou ABC1D23)" });
    if (new Set(v.trecho).size !== v.trecho.length)
      ctx.addIssue({ code: "custom", path: ["trecho"], message: "UF repetida no trecho" });
    if (v.trecho.includes(v.via_uf))
      ctx.addIssue({ code: "custom", path: ["trecho"], message: "A UF inicial não pode se repetir no trecho" });
  });

export type ViagemForm = z.input<typeof viagemSchema>;

export function temDoisDocumentos(valor?: string | null): boolean {
  return /^\d+\s*\/\s*\d+$/.test(valor?.trim() ?? "");
}

export function validarDocumentosDuplos(
  { mc, mdf }: { mc: string; mdf?: string | null | undefined },
  anterior?: { mc: string; mdf?: string | null | undefined },
): { campo: "mc" | "mdf"; mensagem: string } | null {
  if (anterior && mc.trim() === anterior.mc.trim() && (mdf?.trim() ?? "") === (anterior.mdf?.trim() ?? "")) {
    return null;
  }
  const doisMc = temDoisDocumentos(mc);
  if (doisMc === temDoisDocumentos(mdf)) return null;
  return doisMc
    ? { campo: "mdf", mensagem: "Para registrar 2 MC, informe 2 MDF separados por barra." }
    : { campo: "mc", mensagem: "Para registrar 2 MDF, informe 2 MC separados por barra." };
}


export const emptyViagem = (): ViagemForm => ({
  data: todayISO(),
  tipo_mc: "Viagem",
  mc: "",
  awb: "",
  mdf: "",
  placa_cavalo: "",
  placa_carreta: "",
  motorista_nome: "",
  motorista_cpf: "",
  motorista_tipo: "",
  contrato: "",
  ciot: "",
  status_ciot: "Pendente",
  modal: "Rodoviário",
  via_uf: "" as UF,
  trecho: [],
  status_viagem: "Aguardando",
  prazo_dias: null,
  fuso_horario: "",
  balsa_empurrador: "",
  capitao_nome: "",
  porto: "",
  base: "",
});

const n = (s?: string) => (s && s.trim() ? s.trim() : null);

/** Converte o formulário validado para a linha do banco. */
export function toRow(v: z.output<typeof viagemSchema>) {
  return {
    ...(v.planejamento !== undefined ? { planejamento: v.planejamento } : {}),
    ...(v.etapas !== undefined ? { etapas: v.etapas } : {}),
    ...(v.documentos !== undefined ? { documentos: v.documentos } : {}),
    ...(v.motorista_cadastro_id !== undefined ? { motorista_cadastro_id: v.motorista_cadastro_id } : {}),
    ...(v.veiculo_cadastro_id !== undefined ? { veiculo_cadastro_id: v.veiculo_cadastro_id } : {}),
    data: v.data,
    tipo_mc: v.tipo_mc,
    mc: v.mc.trim(),
    mdf: n(v.mdf),
    ...(v.awb !== undefined ? { awb: n(v.awb) } : {}),
    placa_cavalo: v.placa_cavalo ? normalizePlaca(v.placa_cavalo) : null,
    placa_carreta: v.placa_carreta ? normalizePlaca(v.placa_carreta) : null,
    motorista_nome: n(v.motorista_nome),
    motorista_cpf: v.motorista_cpf ? onlyDigits(v.motorista_cpf) : null,
    motorista_tipo: v.motorista_tipo || null,
    contrato: n(v.contrato),
    ciot: n(v.ciot),
    status_ciot: v.status_ciot,
    modal: v.modal,
    via_uf: v.via_uf,
    trecho: v.trecho,
    status_viagem: v.status_viagem,
    ...(v.fuso_horario !== undefined ? { fuso_horario: v.fuso_horario } : {}),
    ...(v.prazo_dias !== undefined ? { prazo_dias: v.prazo_dias } : {}),
    balsa_empurrador: n(v.balsa_empurrador),
    capitao_nome: n(v.capitao_nome),
    porto: n(v.porto),
    base: n(v.base),
  };
}
