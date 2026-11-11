export const FUSOS_BRASIL = [
  { valor: "America/Sao_Paulo", nome: "Brasília, Sudeste e Sul" },
  { valor: "America/Bahia", nome: "Bahia" },
  { valor: "America/Araguaina", nome: "Tocantins" },
  { valor: "America/Fortaleza", nome: "Ceará, Maranhão, Piauí, Paraíba e Rio Grande do Norte" },
  { valor: "America/Recife", nome: "Pernambuco" },
  { valor: "America/Maceio", nome: "Alagoas e Sergipe" },
  { valor: "America/Belem", nome: "Pará e Amapá" },
  { valor: "America/Santarem", nome: "Pará — Santarém" },
  { valor: "America/Manaus", nome: "Amazonas — região de Manaus" },
  { valor: "America/Eirunepe", nome: "Amazonas — região oeste" },
  { valor: "America/Boa_Vista", nome: "Roraima" },
  { valor: "America/Porto_Velho", nome: "Rondônia" },
  { valor: "America/Cuiaba", nome: "Mato Grosso" },
  { valor: "America/Campo_Grande", nome: "Mato Grosso do Sul" },
  { valor: "America/Rio_Branco", nome: "Acre" },
  { valor: "America/Noronha", nome: "Fernando de Noronha e ilhas oceânicas" },
] as const;
export type FusoBrasil = (typeof FUSOS_BRASIL)[number]["valor"];
export const FUSOS_VALORES = FUSOS_BRASIL.map((fuso) => fuso.valor) as [
  FusoBrasil,
  ...FusoBrasil[],
];

export function fusoDaOrigem(uf: string): FusoBrasil {
  const porUf: Record<string, FusoBrasil> = {
    AC: "America/Rio_Branco",
    AM: "America/Manaus",
    AP: "America/Belem",
    PA: "America/Belem",
    RR: "America/Boa_Vista",
    RO: "America/Porto_Velho",
    MT: "America/Cuiaba",
    MS: "America/Campo_Grande",
    BA: "America/Bahia",
    TO: "America/Araguaina",
    CE: "America/Fortaleza",
    MA: "America/Fortaleza",
    PI: "America/Fortaleza",
    PB: "America/Fortaleza",
    RN: "America/Fortaleza",
    PE: "America/Recife",
    AL: "America/Maceio",
    SE: "America/Maceio",
  };
  return porUf[uf] ?? "America/Sao_Paulo";
}

export function fusoViagem(viagem: { fuso_horario?: string | null; via_uf?: string }) {
  return viagem.fuso_horario || fusoDaOrigem(viagem.via_uf ?? "");
}

const formatadores = Object.fromEntries(
  FUSOS_BRASIL.map((fuso) => [
    fuso.valor,
    new Intl.DateTimeFormat("en-US", {
      timeZone: fuso.valor,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }),
  ]),
);

export function hojeNoFuso(fuso: string, now = new Date()) {
  const parts = formatadores[fuso]!.formatToParts(now);
  const value = (key: string) => parts.find((part) => part.type === key)!.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function nomeFuso(fuso: string) {
  return FUSOS_BRASIL.find((item) => item.valor === fuso)?.nome ?? fuso;
}
