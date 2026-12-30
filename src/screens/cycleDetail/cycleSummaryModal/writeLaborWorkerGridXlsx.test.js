import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { buildWorkerLaborGrid, dateLabel } from "../../../utils/cycleSummary";
import { buildLaborWorkerGridWorkbook } from "./writeLaborWorkerGridXlsx";

const D1 = "2026-10-01";
const D2 = "2026-10-02";
const ANA = "11111111-1";
const BETO = "12345678-5";

const wd = (rut, date, data) => ({ workerRut: rut, workerId: rut, date, ...data });
const wdMapOf = (list) => Object.fromEntries(
  list.map(([ck, w]) => [`${w.workerRut}__${w.date}__${ck}`, w]),
);
const peopleOf = (list) => [
  { id: ANA, rut: ANA, name: "Ana Pérez" },
  { id: BETO, rut: BETO, name: "Beto Soto" },
].filter((p) => list.includes(p.rut));

// Cosecha: Ana cosecha los dos días y Beto solo el primero.
const HARVEST = { id: "LC", name: "Cosecha", type: "cosecha", workers: peopleOf([ANA, BETO]) };
const harvestGrid = buildWorkerLaborGrid(HARVEST, wdMapOf([
  ["0_1", wd(ANA, D1, { qty: 100, qualityX: 0, containerY: 1, amount: 90000 })],
  ["0_1", wd(ANA, D2, { qty: 50, qualityX: 0, containerY: 1, amount: 45000 })],
  ["0_1", wd(BETO, D1, { qty: 80, qualityX: 0, containerY: 1, amount: 72000 })],
]));
const HARVEST_PRICES = { LC: { [D1]: { "0_1": { price: 900, mode: "unit" } }, [D2]: { "0_1": { price: 900, mode: "unit" } } } };

// Jornada con horas extras: Ana trabaja los dos días, con horas extras el
// primero; Beto, solo el segundo.
const HE = { id: "LH", name: "Jornadas HE", type: "tratoHE", overtimeRate: 5000, workers: peopleOf([ANA, BETO]) };
const heGrid = buildWorkerLaborGrid(HE, wdMapOf([
  ["0_0", wd(ANA, D1, { qty: 30000, overtimeHours: 2, amount: 40000 })],
  ["0_0", wd(ANA, D2, { qty: 30000, amount: 30000 })],
  ["0_0", wd(BETO, D2, { qty: 30000, amount: 30000 })],
]));

// Pago al día: el monto es la única cifra del día.
const MAIN = { id: "LM", name: "Principal", type: "main", workers: peopleOf([ANA, BETO]) };
const mainGrid = buildWorkerLaborGrid(MAIN, wdMapOf([
  ["0_0", wd(ANA, D1, { amount: 25000 })],
  ["0_0", wd(ANA, D2, { amount: 25000 })],
  ["0_0", wd(BETO, D1, { amount: 25000 })],
]));

const bookOf = ({ labor, grid, dayPrices = {}, unit, ...opts }) =>
  buildLaborWorkerGridWorkbook(ExcelJS, {
    catalogs: {},
    dates: grid.dates,
    dayPrices,
    displayName: labor.name,
    labor,
    redDates: new Set(),
    unit,
    workers: grid.workers,
    ...opts,
  });
const sheetOf = (args) => bookOf(args).worksheets[0];

// Lo que muestra una celda: el texto, el número o la fórmula con "=".
const shown = (ws, row, col) => {
  const v = ws.getCell(row, col).value;
  if (v == null) return "";
  if (typeof v === "object") return v.formula ? `=${v.formula}` : String(v.result ?? "");
  return String(v);
};
const rowTexts = (ws, row, from, to) => {
  const out = [];
  for (let col = from; col <= to; col++) out.push(shown(ws, row, col));
  return out;
};
// La fila cuya primera columna dice `label` (col B).
const rowOf = (ws, label) => {
  let found = 0;
  ws.eachRow({ includeEmpty: false }, (row, number) => {
    if (String(row.getCell(2).value || "") === label) found = number;
  });
  return found;
};
const everyCell = (ws) => {
  const out = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    row.eachCell({ includeEmpty: false }, (cell) => out.push(cell));
  });
  return out;
};
const hasMoneyFormat = (ws) => everyCell(ws).some((c) => String(c.numFmt || "").includes("$"));
const allTexts = (ws) => everyCell(ws).map((c) => shown(ws, c.row, c.col));

describe("writeLaborWorkerGridXlsx", () => {
  it("la hoja completa trae el RUT, la fila de precios y el Total $", () => {
    const ws = sheetOf({ labor: HARVEST, grid: harvestGrid, dayPrices: HARVEST_PRICES, unit: "kilos" });
    expect(shown(ws, 2, 3)).toBe("RUT");
    expect(allTexts(ws)).toContain("Precios →");
    expect(allTexts(ws)).toContain("900"); // el precio del día, editable
    expect(allTexts(ws)).toContain("Total $");
    expect(hasMoneyFormat(ws)).toBe(true);
  });

  it("sin montos no trae precios, montos ni Total $, y dice cuántas personas trabajaron", () => {
    const ws = sheetOf({
      labor: HARVEST, grid: harvestGrid, dayPrices: HARVEST_PRICES, unit: "kilos",
      hideAmounts: true, hideRut: true,
    });
    const texts = allTexts(ws);
    expect(texts).not.toContain("Total $");
    expect(texts).not.toContain("Precios →");
    expect(texts).not.toContain("900");
    expect(hasMoneyFormat(ws)).toBe(false);

    // Sin RUT, los días arrancan en la columna de al lado del nombre.
    expect(shown(ws, 2, 2)).toBe("Trabajador");
    expect(texts).not.toContain("RUT");
    expect(texts).not.toContain(ANA);
    expect(shown(ws, 2, 3)).toBe(dateLabel(D1));
    expect(shown(ws, 2, 4)).toBe(dateLabel(D2));
    // Con combos, el total de cada uno; sin montos no hay Total $ al lado.
    expect(shown(ws, 2, 5)).toBe("Total calidad 0/envase 1");
    expect(shown(ws, 2, 6)).toBe("");

    // Los kilos de cada día; el día que Beto no trabajó queda vacío.
    const ana = rowOf(ws, "Ana Pérez");
    const beto = rowOf(ws, "Beto Soto");
    expect(rowTexts(ws, ana, 3, 4)).toEqual(["100", "50"]);
    expect(rowTexts(ws, beto, 3, 4)).toEqual(["80", ""]);

    // Los totales siguen siendo sumas de Excel.
    expect(shown(ws, ana, 5)).toBe("=SUM(C4,D4)");
    expect(shown(ws, rowOf(ws, "Total día"), 3)).toBe(`=SUM(C${ana}:C${beto})`);
    expect(rowTexts(ws, rowOf(ws, "Personas"), 3, 4)).toEqual(["2", "1"]);
  });

  it("sin montos, la jornada con horas extras va con ✓ y sus horas", () => {
    const ws = sheetOf({ labor: HE, grid: heGrid, unit: "Jornadas", hideAmounts: true });
    expect(hasMoneyFormat(ws)).toBe(false);
    expect(allTexts(ws)).not.toContain("Total Base");

    // Dos columnas por día: el ✓ y sus horas extras.
    expect(rowTexts(ws, 2, 4, 7)).toEqual([
      dateLabel(D1), `Horas ${dateLabel(D1)}`, dateLabel(D2), `Horas ${dateLabel(D2)}`,
    ]);
    expect(rowTexts(ws, 2, 8, 9)).toEqual(["Total Jornadas", "Total HE"]);

    const ana = rowOf(ws, "Ana Pérez");
    const beto = rowOf(ws, "Beto Soto");
    expect(rowTexts(ws, ana, 4, 7)).toEqual(["✓", "2", "✓", "0"]);
    expect(rowTexts(ws, beto, 4, 7)).toEqual(["", "", "✓", "0"]);
    // Las jornadas se cuentan y las horas se suman.
    expect(shown(ws, ana, 8)).toBe("=COUNTA(D3,F3)");
    expect(shown(ws, ana, 9)).toBe("=SUM(E3,G3)");
    expect(rowTexts(ws, rowOf(ws, "Personas"), 4, 6)).toEqual(["1", "", "2"]);
  });

  it("sin montos, el pago al día va con ✓ y el total de jornadas", () => {
    const ws = sheetOf({ labor: MAIN, grid: mainGrid, unit: "Jornadas", hideAmounts: true });
    expect(hasMoneyFormat(ws)).toBe(false);
    expect(rowTexts(ws, 2, 4, 6)).toEqual([dateLabel(D1), dateLabel(D2), "Total Jornadas"]);

    const ana = rowOf(ws, "Ana Pérez");
    const beto = rowOf(ws, "Beto Soto");
    expect(rowTexts(ws, ana, 4, 5)).toEqual(["✓", "✓"]);
    expect(rowTexts(ws, beto, 4, 5)).toEqual(["✓", ""]);
    expect(shown(ws, ana, 6)).toBe("=COUNTA(D3,E3)");
    expect(rowTexts(ws, rowOf(ws, "Personas"), 4, 5)).toEqual(["2", "1"]);
  });

  it("la jornada con horas extras trae la tarifa HE editable y el Total $ que la usa", () => {
    const ws = sheetOf({ labor: HE, grid: heGrid, unit: "Jornadas" });
    expect(rowTexts(ws, 2, 10, 13)).toEqual(["Total Base", "Total Horas", "Total Extras", "Total $"]);
    expect(allTexts(ws)).toContain("Tarifa HE $/hora");
    const rate = rowOf(ws, "Tarifa HE $/hora");
    expect(shown(ws, rate, 3)).toBe("5000");
    expect(shown(ws, rowOf(ws, "Ana Pérez"), 13)).toBe("=J3+K3*$C$" + rate + "+L3");
    expect(allTexts(ws)).not.toContain("Personas");
  });

  it("con el RUT oculto y los montos a la vista, la hoja conserva los montos", () => {
    const ws = sheetOf({ labor: MAIN, grid: mainGrid, unit: "Jornadas", hideRut: true });
    expect(allTexts(ws)).not.toContain("RUT");
    expect(allTexts(ws)).toContain("Total $");
    expect(hasMoneyFormat(ws)).toBe(true);
    expect(shown(ws, 2, 3)).toBe(`${dateLabel(D1)} ($)`);
  });

  it("el libro se escribe en los dos modos", async () => {
    for (const opts of [{}, { hideAmounts: true }, { hideAmounts: true, hideRut: true }]) {
      for (const [labor, grid, unit, dayPrices] of [
        [HARVEST, harvestGrid, "kilos", HARVEST_PRICES],
        [HE, heGrid, "Jornadas", {}],
        [MAIN, mainGrid, "Jornadas", {}],
      ]) {
        const buf = await bookOf({ labor, grid, unit, dayPrices, ...opts }).xlsx.writeBuffer();
        expect(buf.byteLength).toBeGreaterThan(0);
      }
    }
  });
});
