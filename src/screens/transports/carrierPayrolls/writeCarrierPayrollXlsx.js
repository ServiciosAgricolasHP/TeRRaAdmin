// Excel de una nómina de transporte, con las mismas filas, columnas y totales
// que su detalle en pantalla.
import { bankName } from "../../../utils/banks";
import { dmyOf } from "../../../utils/dates";
import { formatRutForDisplay } from "../../../utils/rutUtils";
import { sheetName } from "../../../utils/sheetNames";

const NONE = [];

const periodText = (p) =>
  p.periodFrom || p.periodTo ? `${dmyOf(p.periodFrom) || "?"} → ${dmyOf(p.periodTo) || "?"}` : "—";

const methodText = (row) =>
  row.method === "cheque"
    ? `Cheque${row.cheque?.chequeNumber ? ` N° ${row.cheque.chequeNumber}` : ""}`
    : "Transferencia";

const accountText = (row) =>
  row.method === "cheque"
    ? row.cheque?.bankCode
      ? bankName(row.cheque.bankCode)
      : ""
    : `${bankName(row.bank?.bankCode)} · ${row.bank?.accountNumber || ""}`;

export async function writeCarrierPayrollXlsx(payroll) {
  const ExcelJS = (await import("exceljs")).default;
  const rows = payroll.items || NONE;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName(payroll.name || "Nómina de transporte"));
  ws.getColumn(1).width = 6; // restricción de layout: col A vacía

  const HEADER_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFB7DEE8" } };
  const TOTAL_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFE699" } };
  const thinBorder = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
  const moneyFmt = '"$"#,##0';

  const cols = [
    { label: "Transportista", width: 30 },
    { label: "Titular", width: 30 },
    { label: "RUT", width: 14 },
    { label: "Forma de pago", width: 20 },
    { label: "Cuenta", width: 30 },
    { label: "Estado", width: 18 },
    { label: "Se le paga", width: 16, money: true },
  ];
  const firstMoney = 2 + cols.findIndex((c) => c.money);

  let r = 2; // fila 1 vacía
  ws.getCell(r, 2).value = payroll.name || "Nómina de transporte";
  ws.getCell(r, 2).font = { bold: true, size: 13 };
  r++;
  ws.getCell(r, 2).value = `${periodText(payroll)} · ${rows.length} transportista${rows.length === 1 ? "" : "s"}`;
  ws.getCell(r, 2).font = { size: 10, color: { argb: "FF666666" } };
  r += 2;

  cols.forEach((col, i) => {
    const c = ws.getCell(r, 2 + i);
    c.value = col.label;
    c.font = { bold: true };
    c.fill = HEADER_FILL;
    c.border = thinBorder;
    ws.getColumn(2 + i).width = col.width;
  });
  r++;

  const writeRow = (values, { fill = null, bold = false } = {}) => {
    values.forEach((v, i) => {
      const c = ws.getCell(r, 2 + i);
      if (v != null) c.value = v;
      if (2 + i >= firstMoney) c.numFmt = moneyFmt;
      if (fill) c.fill = fill;
      if (bold) c.font = { bold: true };
      c.border = thinBorder;
    });
    r++;
  };

  for (const row of rows) {
    writeRow([
      row.carrierName,
      row.method === "bank" ? row.bank?.holderName || "" : "",
      row.method === "bank" && row.bank?.holderRut ? formatRutForDisplay(row.bank.holderRut) : "",
      methodText(row),
      accountText(row),
      row.paidAt ? `Pagada ${dmyOf(row.paidAt.slice(0, 10))}` : "Pendiente",
      row.amount,
    ]);
  }
  writeRow(["Total", "", "", "", "", "", payroll.total], { fill: TOTAL_FILL, bold: true });

  if (payroll.notes) {
    r++;
    ws.getCell(r, 2).value = payroll.notes;
    ws.getCell(r, 2).font = { size: 10, color: { argb: "FF666666" } };
  }

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${payroll.name || "nomina_transporte"}`.replace(/[/\\\s]+/g, "_") + ".xlsx";
  a.click();
  URL.revokeObjectURL(url);
}
