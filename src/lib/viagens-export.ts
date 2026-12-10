import type { Row } from "write-excel-file/browser";
import { andamento } from "./acompanhamento.ts";
import { fusoViagem, nomeFuso } from "./fusos.ts";
import type { Viagem } from "./viagens-api";
import { formatDateBR, maskCpfForList, rotuloTipoMc, todayISO } from "./viagens.ts";

function cpfMascarado(cpf: string | null) {
  return cpf?.includes("*") ? cpf : cpf ? maskCpfForList(cpf) : "";
}

function baixar(blob: Blob, extensao: "pdf" | "xlsx") {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `viagens-${todayISO()}.${extensao}`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function criarExcel(viagens: Viagem[]) {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const columns = [
    { header: "Data", key: "data", width: 14, style: { numFmt: "dd/mm/yyyy" } },
    { header: "Tipo MC", key: "tipo_mc", width: 23 },
    { header: "MC", key: "mc", width: 16 },
    { header: "MDF", key: "mdf", width: 20 },
    { header: "Placa do cavalo", key: "placa_cavalo", width: 18 },
    { header: "Placa da carreta", key: "placa_carreta", width: 19 },
    { header: "Motorista", key: "motorista_nome", width: 28 },
    { header: "CPF (mascarado)", key: "motorista_cpf", width: 20 },
    { header: "Tipo de motorista", key: "motorista_tipo", width: 20 },
    { header: "Contrato", key: "contrato", width: 18 },
    { header: "CIOT", key: "ciot", width: 18 },
    { header: "Status CIOT", key: "status_ciot", width: 18 },
    { header: "Modal", key: "modal", width: 16 },
    { header: "Via (UF inicial)", key: "via_uf", width: 18 },
    { header: "Trecho", key: "trecho", width: 30 },
    { header: "Status da viagem", key: "status_viagem", width: 21 },
    { header: "Início da viagem", key: "inicio_em", width: 18 },
    { header: "Prazo (dias)", key: "prazo_dias", width: 14 },
    { header: "Previsão de término", key: "previsao", width: 20 },
    { header: "Dias decorridos", key: "dias_decorridos", width: 18 },
    { header: "Dias de atraso", key: "dias_atraso", width: 17 },
    { header: "Conclusão", key: "conclusao_em", width: 18 },
    { header: "Fuso horário", key: "fuso", width: 30 },
    { header: "Balsa / Empurrador", key: "balsa_empurrador", width: 25 },
    { header: "Nome do capitão", key: "capitao_nome", width: 25 },
    { header: "Porto", key: "porto", width: 22 },
    { header: "Base", key: "base", width: 22 },
  ] as const;
  const rows: Row[] = [columns.map((column) => ({
    value: column.header,
    fontWeight: "bold" as const,
    color: "#FFFFFF",
    backgroundColor: "#17334D",
    height: 24,
  }))];
  const agora = new Date();
  for (const viagem of viagens) {
    const prazo = andamento(viagem, agora);
    const date = new Date(`${viagem.data}T00:00:00Z`);
    const registro = {
      ...viagem,
      tipo_mc: rotuloTipoMc(viagem.tipo_mc),
      inicio_em: formatDateBR(viagem.inicio_em),
      conclusao_em: formatDateBR(viagem.conclusao_em),
      previsao: formatDateBR(prazo.previsao),
      dias_decorridos: prazo.dias,
      dias_atraso: prazo.atraso,
      fuso: nomeFuso(fusoViagem(viagem)),
      data: Number.isNaN(date.getTime()) ? viagem.data : date,
      motorista_cpf: cpfMascarado(viagem.motorista_cpf),
      trecho: viagem.trecho.join(" > "),
    };
    rows.push(columns.map((column) => registro[column.key]));
  }
  return writeExcelFile(rows, {
    sheet: "Viagens",
    columns: columns.map(({ width }) => ({ width })),
    stickyRowsCount: 1,
    dateFormat: "dd/mm/yyyy",
  }, {
    worker: false,
    features: [{
      files: {
        transform: {
          "xl/worksheets/sheet{id}.xml": {
            transform: (content) => content.replace("</sheetData>", `</sheetData><autoFilter ref="A1:AA${rows.length}"/>`),
          },
        },
      },
    }],
  }).toArrayBuffer();
}

const linha = (label: string, value: string | null) => value ? `${label} ${value}` : "";
const grupo = (...values: (string | null)[]) => values.filter(Boolean).join("\n") || "-";

export async function criarPdf(viagens: Viagem[]) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const agora = new Date();
  const pdf = new jsPDF({ orientation: "landscape", format: "a4", unit: "mm" });
  pdf.setProperties({ title: "Controle de Viagens", subject: "Relatório de viagens" });
  autoTable(pdf, {
    startY: 28,
    margin: { top: 28, bottom: 13, left: 10, right: 10 },
    head: [["Viagem", "Placas", "Motorista", "Documentação", "Rota", "Status da viagem", "Trecho fluvial e base"]],
    body: viagens.map((v) => {
      const prazo = andamento(v, agora);
      return [
        grupo(formatDateBR(v.data), rotuloTipoMc(v.tipo_mc), linha("MC", v.mc), linha("MDF", v.mdf)),
        grupo(linha("Cavalo", v.placa_cavalo), linha("Carreta", v.placa_carreta)),
        grupo(v.motorista_nome, cpfMascarado(v.motorista_cpf), v.motorista_tipo),
        grupo(linha("Contrato", v.contrato), linha("CIOT", v.ciot), v.status_ciot),
        grupo(v.modal, linha("Via", v.via_uf), linha("Trecho", v.trecho.join(" > "))),
        grupo(v.status_viagem,
          prazo.dias !== null ? `Dia ${prazo.dias}${v.prazo_dias ? ` de ${v.prazo_dias}` : ""}` : "",
          prazo.previsao ? `Previsão ${formatDateBR(prazo.previsao)}` : "",
          prazo.atraso > 0 ? `${prazo.atraso} dias de atraso` : ""),
        grupo(linha("Balsa / empurrador", v.balsa_empurrador), linha("Capitão", v.capitao_nome),
          linha("Porto", v.porto), linha("Base", v.base)),
      ];
    }),
    styles: { font: "helvetica", fontSize: 8, cellPadding: 2, overflow: "linebreak", valign: "top" },
    headStyles: { fillColor: [23, 51, 77], textColor: 255 },
    alternateRowStyles: { fillColor: [241, 245, 249] },
    rowPageBreak: "avoid",
    columnStyles: {
      0: { cellWidth: 37 }, 1: { cellWidth: 30 }, 2: { cellWidth: 39 },
      3: { cellWidth: 37 }, 4: { cellWidth: 45 }, 5: { cellWidth: 26 }, 6: { cellWidth: 63 },
    },
    didDrawPage: () => {
      pdf.setTextColor(23, 51, 77);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(15);
      pdf.text("Controle de Viagens", 10, 13);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.text(`Relatório emitido em ${formatDateBR(todayISO())}  |  ${viagens.length} ${viagens.length === 1 ? "registro" : "registros"}`, 10, 21);
    },
  });
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setTextColor(70);
    pdf.setFontSize(8);
    pdf.text(`Página ${page} de ${pages}`, 287, 202, { align: "right" });
  }
  return pdf;
}

export async function exportarViagens(viagens: Viagem[], formato: "pdf" | "xlsx") {
  if (formato === "pdf") {
    baixar((await criarPdf(viagens)).output("blob"), formato);
    return;
  }
  const buffer = await criarExcel(viagens);
  baixar(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), formato);
}
