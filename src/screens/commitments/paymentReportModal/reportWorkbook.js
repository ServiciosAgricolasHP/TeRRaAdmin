// El libro de Excel de un informe de deudas (ExcelJS, lazy). Convención del
// proyecto: columna A vacía de ancho 6 y fila 1 vacía. Cada hoja abre con su
// título en B2, el subtítulo en B3 y la tabla desde la fila 5. Una fila es la
// lista de valores, o `{ values, bold }` para un subtotal y `{ values, muted }`
// para un detalle de la fila de arriba (en gris).
export async function reportWorkbook(subtitle) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const MONEY = '"$"#,##0';

  const sheet = (name, title, columns, rows, totalRow) => {
    const ws = wb.addWorksheet(name);
    ws.getColumn(1).width = 6;
    ws.getCell("B2").value = title;
    ws.getCell("B2").font = { bold: true, size: 14 };
    ws.getCell("B3").value = subtitle;
    ws.getCell("B3").font = { color: { argb: "FF4B5563" } };
    columns.forEach((col, i) => {
      const cell = ws.getRow(5).getCell(i + 2);
      cell.value = col.label;
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF374151" } };
      ws.getColumn(i + 2).width = col.width || 14;
    });
    const all = totalRow ? [...rows, totalRow] : rows;
    all.forEach((entry, r) => {
      const values = Array.isArray(entry) ? entry : entry.values;
      const row = ws.getRow(6 + r);
      values.forEach((v, i) => {
        const cell = row.getCell(i + 2);
        cell.value = v;
        if (columns[i].money) cell.numFmt = MONEY;
      });
      if (entry.bold || (totalRow && r === all.length - 1)) row.font = { bold: true };
      else if (entry.muted) row.font = { color: { argb: "FF6B7280" } };
    });
    return ws;
  };

  const save = async (fileBase) => {
    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileBase}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return { sheet, save };
}
