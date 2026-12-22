import { DATA_COLUMNS } from "../../../utils/hiringDataSheet";
import { sheetName } from "../../../utils/sheetNames";

// La hoja `Datos` para el generador de contratos, con las filas de
// `dataRow` (`utils/hiringDataSheet.js`). Es la excepción a la columna A y la
// fila 1 vacías de los Excel del proyecto: el generador lee los encabezados
// en la fila 1, desde la columna A, y cada valor como texto.
export async function writeHiringDataXlsx({ rows, fileName }) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName("Datos"));
  ws.columns = DATA_COLUMNS.map((key) => ({ header: key, key, width: ["NOMBRE", "DIRECCION", "DIRECCIONE", "EMAILT", "LABOR", "EMPRESA", "TIPODETRABAJO"].includes(key) ? 30 : 14 }));
  ws.getRow(1).font = { bold: true };
  for (const row of rows) ws.addRow(row);

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
