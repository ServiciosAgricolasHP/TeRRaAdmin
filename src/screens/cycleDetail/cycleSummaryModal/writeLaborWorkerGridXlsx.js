import { containerLabel, getDayCombos, getTratoTiers, qualityLabel, tratoTypeLabel } from "../../../utils/cosechaCombos";
import { dateLabel } from "../../../utils/cycleSummary";
import { sheetName } from "../../../utils/sheetNames";

// Arma la grilla trabajador × día de una labor en un libro de Excel, con
// fórmulas.
// Restricciones de layout:
//   - Col A vacía (width = 6, mitad de una columna normal de 12).
//   - Fila 1 vacía.
//   - Todos los datos arrancan desde la col B / fila 2.
//
// Por tipo:
//   - tratoHE → 3 cols por día (Base, Horas, Extras). Tarifa HE editable
//     al pie. Total $ = TotalBase + TotalHoras × tarifa_HE + TotalExtras.
//   - cosecha → 1 col por (día, combo) con kg + 1 col $ por día (fórmula).
//     El precio de cada (día, combo) va en una fila editable del encabezado.
//   - trato   → igual que cosecha, con tiers.
//   - el resto (main, supervision, extra, tratoEtapas) → 1 col por día con
//     el monto; totales con SUM.
//
// `hideRut` saca la columna RUT. `hideAmounts` deja la hoja como asistencia,
// igual que la grilla en pantalla: sin la fila de precios, el monto de cada
// día, los pisos, la tarifa HE ni el Total $; cada día lleva la cantidad en
// cosecha y trato y ✓ en el resto, con las horas extras en su propia columna
// en tratoHE, y al pie va cuántas personas trabajaron cada día.
export function buildLaborWorkerGridWorkbook(ExcelJS, {
  catalogs,
  dates,
  dayPrices,
  displayName,
  hideAmounts = false,
  hideRut = false,
  labor,
  redDates,
  unit,
  workers,
}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName(displayName || "Resumen"));

  const t = labor?.type;
  const isHE = t === "tratoHE";
  const isHarvest = t === "cosecha";
  const isPiecework = t === "trato";
  const isStages = t === "tratoEtapas";
  const showAmounts = !hideAmounts;
  const showRut = !hideRut;

  const colLetter = (n) => {
    let s = "";
    let x = n;
    while (x > 0) {
      const r = (x - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      x = Math.floor((x - 1) / 26);
    }
    return s;
  };

  const HEADER_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FF9DC3E6" } };
  const TOTAL_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC6EFCE" } };
  const PRICE_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2CC" } };
  const RED_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFC7CE" } };
  const thinBorder = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
  const hairBorder = { top: { style: "hair" }, left: { style: "hair" }, bottom: { style: "hair" }, right: { style: "hair" } };

  // Formato de cada columna, que usan las filas de datos. La fila de totales
  // toma su primera sección, la de los positivos, porque siempre tiene valor.
  const MONEY_FMT = '"$"#,##0;[Red]-"$"#,##0;""';
  const HOURS_FMT = '#,##0.0;[Red]-#,##0.0;""';
  const QTY_FMT = '#,##0;[Red]-#,##0;""';
  const colFmt = new Map();
  // Columnas con ✓: van centradas y sin formato numérico.
  const checkCols = new Set();
  const footFmt = (col) => (colFmt.get(col) || "").split(";")[0];

  // Restricciones de layout: col A vacía + fila 1 vacía.
  const COL_FIXED_START = 2; // col B = Trabajador
  const COL_RUT = 3; // col C = RUT, fuera con "Ocultar RUT"
  const COL_LAST_FIXED = showRut ? COL_RUT : COL_FIXED_START;

  // ────────────────────────────────────────────────────────────────────
  // Combos (cosecha) o tiers (trato).
  // ────────────────────────────────────────────────────────────────────
  // combos: lista ordenada de { key, label }. El precio varía por
  // (fecha, key): sale de `dayPrices` y va en una fila de precios dentro
  // del encabezado, una celda por día y combo.
  let combos = [];
  if (isHarvest) {
    const seen = new Map(); // key -> { qx, cy }
    for (const w of workers) {
      for (const c of w.byDate.values()) {
        for (const [k, b] of c.byCombo) {
          if (!seen.has(k)) seen.set(k, { qx: b.qx, cy: b.cy });
        }
      }
    }
    combos = [...seen.entries()].map(([key, m]) => ({
      key,
      qx: m.qx, cy: m.cy,
      label: `${qualityLabel(catalogs, m.qx)}/${containerLabel(catalogs, m.cy)}`.toLowerCase(),
    })).sort((a, b) => a.key.localeCompare(b.key));
  } else if (isPiecework) {
    const seen = new Map();
    for (const w of workers) {
      for (const c of w.byDate.values()) {
        for (const [k] of c.byTier) {
          if (!seen.has(k)) seen.set(k, true);
        }
      }
    }
    combos = [...seen.keys()].map((key) => {
      const idx = key.startsWith("t") ? Number(key.slice(1)) : 0;
      const ttLabel = tratoTypeLabel(catalogs, labor?.tratoType ?? 0);
      return { key, label: `P${idx + 1} ${ttLabel}`.trim() };
    }).sort((a, b) => a.key.localeCompare(b.key));
  }
  const useCombos = (isHarvest || isPiecework) && combos.length > 0;

  // Precio por (fecha, key) desde dayPrices, con los helpers que normalizan
  // los formatos antiguos (precio plano o clave "0_0"):
  //   - cosecha: getDayCombos devuelve [{ key:"x_y", price }, ...]
  //   - trato:   getTratoTiers devuelve [{ key:"tN", price }, ...]
  const priceFor = (date, key) => {
    if (!labor?.id) return 0;
    if (isHarvest) {
      const list = getDayCombos(dayPrices, labor.id, date, "unit");
      const hit = list.find((c) => c.key === key);
      return Number(hit?.price) || 0;
    }
    if (isPiecework) {
      const list = getTratoTiers(dayPrices, labor.id, date, "unit");
      const hit = list.find((c) => c.key === key);
      return Number(hit?.price) || 0;
    }
    return 0;
  };

  // Día trabajado, con el mismo criterio que la pantalla: la celda vacía es
  // el día que la persona no trabajó.
  const worked = (c) => !!c && !!(c.qty || c.amount || c.pisoAmount);

  // Por día: cuántas personas trabajaron y cuánto produjeron, para el pie de
  // la hoja de asistencia.
  const dayStats = new Map();
  for (const d of dates) dayStats.set(d, { people: 0, qty: 0 });
  for (const w of workers) {
    for (const [d, c] of w.byDate.entries()) {
      const s = dayStats.get(d);
      if (!s) continue;
      if (worked(c)) s.people += 1;
      s.qty += Number(c?.qty) || 0;
    }
  }

  // ────────────────────────────────────────────────────────────────────
  // Columnas.
  // ────────────────────────────────────────────────────────────────────
  // Celdas de cada día:
  //   tratoHE  → Base / Horas / Extras, o ✓ / Horas sin montos
  //   combos   → una por combo, más el $ del día con montos
  //   el resto → una: la cantidad, el monto o el ✓
  const cellsPerDay = isHE
    ? (showAmounts ? 3 : 2)
    : (useCombos ? combos.length + (showAmounts ? 1 : 0) : 1);

  const COL_FIRST_DAY = COL_LAST_FIXED + 1;
  const COL_AFTER_DAYS = COL_FIRST_DAY + dates.length * cellsPerDay;

  // Columnas de totales, en el orden en que van después de los días.
  let nextTotalCol = COL_AFTER_DAYS;
  const takeCol = () => {
    const col = nextTotalCol;
    nextTotalCol += 1;
    return col;
  };
  let COL_TOTAL_BASE = null, COL_TOTAL_HORAS = null, COL_TOTAL_EXTRAS = null;
  let COL_TOTAL_QTY = null; // Total de la unidad: cantidad o jornadas
  let COL_TOTAL_AMT = null; // Total $, solo con montos
  const COL_TOTAL_QTY_BY_COMBO = []; // un total por combo
  if (isHE && showAmounts) {
    COL_TOTAL_BASE = takeCol();
    COL_TOTAL_HORAS = takeCol();
    COL_TOTAL_EXTRAS = takeCol();
    COL_TOTAL_AMT = takeCol();
  } else if (isHE) {
    COL_TOTAL_QTY = takeCol();
    COL_TOTAL_HORAS = takeCol();
  } else if (useCombos) {
    for (let i = 0; i < combos.length; i++) COL_TOTAL_QTY_BY_COMBO.push(takeCol());
    if (showAmounts) COL_TOTAL_AMT = takeCol();
  } else if (isHarvest || isPiecework) {
    // Sin combos (raro): el total de la cantidad y, al lado, el Total $.
    COL_TOTAL_QTY = takeCol();
    if (showAmounts) COL_TOTAL_AMT = takeCol();
  } else if (showAmounts) {
    COL_TOTAL_AMT = takeCol();
  } else {
    COL_TOTAL_QTY = takeCol();
  }
  const COL_LAST = nextTotalCol - 1;

  dates.forEach((_, di) => {
    const baseCol = COL_FIRST_DAY + di * cellsPerDay;
    for (let i = 0; i < cellsPerDay; i++) {
      const col = baseCol + i;
      if (isHE && showAmounts) colFmt.set(col, i === 1 ? HOURS_FMT : MONEY_FMT);
      else if (isHE) {
        if (i === 0) checkCols.add(col);
        else colFmt.set(col, HOURS_FMT);
      } else if (useCombos) colFmt.set(col, showAmounts && i === combos.length ? MONEY_FMT : QTY_FMT);
      else if (isHarvest || isPiecework) colFmt.set(col, QTY_FMT);
      else if (showAmounts) colFmt.set(col, MONEY_FMT);
      else checkCols.add(col);
    }
  });
  if (COL_TOTAL_BASE) colFmt.set(COL_TOTAL_BASE, MONEY_FMT);
  if (COL_TOTAL_HORAS) colFmt.set(COL_TOTAL_HORAS, HOURS_FMT);
  if (COL_TOTAL_EXTRAS) colFmt.set(COL_TOTAL_EXTRAS, MONEY_FMT);
  if (COL_TOTAL_QTY) colFmt.set(COL_TOTAL_QTY, QTY_FMT);
  if (COL_TOTAL_AMT) colFmt.set(COL_TOTAL_AMT, MONEY_FMT);
  for (const col of COL_TOTAL_QTY_BY_COMBO) colFmt.set(col, QTY_FMT);

  // ────────────────────────────────────────────────────────────────────
  // Encabezado de la tabla principal.
  // ────────────────────────────────────────────────────────────────────
  const HEADER_ROW = 2; // fila 1 vacía
  const headerRow = ws.getRow(HEADER_ROW);
  headerRow.getCell(COL_FIXED_START).value = "Trabajador";
  if (showRut) headerRow.getCell(COL_RUT).value = "RUT";

  // Cosecha/trato con combos: encabezado de tres filas
  //   1: fecha (combinada sobre las columnas del día)
  //   2: nombre del combo / tier y "$" para el subtotal
  //   3: precio por combo (editable) y "$" en la columna del subtotal
  // Sin montos la fila de precios no va, y tratoHE y el resto usan un
  // encabezado de una sola fila.
  const HEADER_ROW_2 = useCombos ? HEADER_ROW + 1 : null;
  const PRICE_HEADER_ROW = useCombos && showAmounts ? HEADER_ROW + 2 : null;
  const subHeaderRow = HEADER_ROW_2 ? ws.getRow(HEADER_ROW_2) : null;
  const priceHeaderRow = PRICE_HEADER_ROW ? ws.getRow(PRICE_HEADER_ROW) : null;

  dates.forEach((d, di) => {
    const lbl = dateLabel(d);
    const baseCol = COL_FIRST_DAY + di * cellsPerDay;
    const isRed = isHE && redDates.has(d);
    if (isHE) {
      if (showAmounts) {
        headerRow.getCell(baseCol).value = `Base ${lbl}`;
        headerRow.getCell(baseCol + 1).value = `Horas ${lbl}`;
        headerRow.getCell(baseCol + 2).value = `Extras ${lbl}`;
      } else {
        headerRow.getCell(baseCol).value = lbl;
        headerRow.getCell(baseCol + 1).value = `Horas ${lbl}`;
      }
      if (isRed) {
        for (let i = 0; i < cellsPerDay; i++) {
          const cc = headerRow.getCell(baseCol + i);
          cc.fill = RED_FILL;
          cc.font = { bold: true, color: { argb: "FF9C0006" } };
        }
      }
    } else if (useCombos) {
      // Fila 1: la fecha, combinada sobre las columnas del día.
      headerRow.getCell(baseCol).value = lbl;
      if (cellsPerDay > 1) ws.mergeCells(HEADER_ROW, baseCol, HEADER_ROW, baseCol + cellsPerDay - 1);
      // Fila 2: nombre de cada combo y "$"
      combos.forEach((cb, ci) => {
        subHeaderRow.getCell(baseCol + ci).value = cb.label;
      });
      if (showAmounts) subHeaderRow.getCell(baseCol + combos.length).value = "$";
      // Fila 3: precios reales del día por combo (editables).
      if (priceHeaderRow) {
        combos.forEach((cb, ci) => {
          const priceCell = priceHeaderRow.getCell(baseCol + ci);
          priceCell.value = priceFor(d, cb.key);
          priceCell.numFmt = '"$"#,##0';
          priceCell.fill = PRICE_FILL;
          priceCell.border = thinBorder;
          priceCell.font = { italic: true };
          priceCell.alignment = { horizontal: "center", vertical: "middle" };
        });
        // En la fila de precios, la columna $ del día lleva solo "$": es el
        // subtotal calculado abajo, no un precio.
        const subAmtPriceCell = priceHeaderRow.getCell(baseCol + combos.length);
        subAmtPriceCell.value = "$";
        subAmtPriceCell.font = { italic: true, color: { argb: "FF888888" } };
        subAmtPriceCell.alignment = { horizontal: "center" };
      }
    } else if (isHarvest || isPiecework) {
      headerRow.getCell(baseCol).value = `${lbl} (${unit || "u"})`;
    } else {
      headerRow.getCell(baseCol).value = showAmounts ? `${lbl} ($)` : lbl;
    }
  });

  // Encabezados de los totales.
  if (isHE && showAmounts) {
    headerRow.getCell(COL_TOTAL_BASE).value = "Total Base";
    headerRow.getCell(COL_TOTAL_HORAS).value = "Total Horas";
    headerRow.getCell(COL_TOTAL_EXTRAS).value = "Total Extras";
  } else if (isHE) {
    headerRow.getCell(COL_TOTAL_QTY).value = `Total ${unit || "u"}`;
    headerRow.getCell(COL_TOTAL_HORAS).value = "Total HE";
  } else if (useCombos) {
    combos.forEach((cb, ci) => {
      headerRow.getCell(COL_TOTAL_QTY_BY_COMBO[ci]).value = `Total ${cb.label}`;
    });
  } else if (COL_TOTAL_QTY) {
    headerRow.getCell(COL_TOTAL_QTY).value = `Total ${unit || "u"}`;
  }
  if (COL_TOTAL_AMT) headerRow.getCell(COL_TOTAL_AMT).value = "Total $";

  // Estilo del encabezado (filas 1 y 2; la fila 3 de precios ya tiene el suyo).
  const styleHeaderCell = (c) => {
    c.font = c.font?.color ? c.font : { bold: true };
    c.fill = c.fill || HEADER_FILL;
    c.border = thinBorder;
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  };
  headerRow.eachCell({ includeEmpty: false }, styleHeaderCell);
  if (subHeaderRow) subHeaderRow.eachCell({ includeEmpty: false }, styleHeaderCell);
  // Etiqueta "Precios →" en la col del nombre (fila de precios).
  if (priceHeaderRow) {
    const lbl = priceHeaderRow.getCell(COL_FIXED_START);
    lbl.value = "Precios →";
    lbl.font = { italic: true, color: { argb: "FF555555" } };
    lbl.alignment = { horizontal: "right" };
  }

  // ────────────────────────────────────────────────────────────────────
  // Filas de datos.
  // ────────────────────────────────────────────────────────────────────
  const DATA_START_ROW = (PRICE_HEADER_ROW || HEADER_ROW_2 || HEADER_ROW) + 1;
  const DATA_END_ROW = DATA_START_ROW + workers.length - 1;

  workers.forEach((w, wi) => {
    const rowNum = DATA_START_ROW + wi;
    const row = ws.getRow(rowNum);
    row.getCell(COL_FIXED_START).value = w.name;
    if (showRut) row.getCell(COL_RUT).value = w.rut;

    dates.forEach((d, di) => {
      const c = w.byDate.get(d);
      const baseCol = COL_FIRST_DAY + di * cellsPerDay;
      const did = worked(c);
      if (isHE && showAmounts) {
        row.getCell(baseCol).value = Number(c?.base) || 0;
        row.getCell(baseCol + 1).value = Number(c?.overtimeHours) || 0;
        row.getCell(baseCol + 2).value = Number(c?.extras) || 0;
      } else if (isHE) {
        if (!did) return;
        row.getCell(baseCol).value = "✓";
        row.getCell(baseCol + 1).value = Number(c?.overtimeHours) || 0;
      } else if (useCombos) {
        // Por combo: cantidad en cada columna y subtotal $ (fórmula) en la última.
        combos.forEach((cb, ci) => {
          const qty = isHarvest
            ? Number(c?.byCombo?.get(cb.key)?.kilos) || 0
            : Number(c?.byTier?.get(cb.key)?.qty) || 0;
          if (showAmounts || qty) row.getCell(baseCol + ci).value = qty;
        });
        if (showAmounts) {
          // Fórmula: cantidad × precio de cada combo, sumadas. El precio
          // está en la fila PRICE_HEADER_ROW (absoluta), en la misma columna
          // que la cantidad (relativa).
          const parts = combos.map((_, ci) => {
            const col = colLetter(baseCol + ci);
            return `${col}${rowNum}*${col}$${PRICE_HEADER_ROW}`;
          });
          row.getCell(baseCol + combos.length).value = { formula: parts.join("+"), result: Number(c?.amount) || 0 };
        }
      } else if (isHarvest || isPiecework) {
        if (showAmounts || did) row.getCell(baseCol).value = Number(c?.qty) || 0;
      } else if (showAmounts) {
        row.getCell(baseCol).value = Number(c?.amount) || 0;
      } else if (did) {
        row.getCell(baseCol).value = "✓";
      }
    });

    // Totales por fila.
    const dayColRefs = (offset) => dates
      .map((_, di) => `${colLetter(COL_FIRST_DAY + di * cellsPerDay + offset)}${rowNum}`)
      .join(",");
    if (isHE && showAmounts) {
      row.getCell(COL_TOTAL_BASE).value = { formula: `SUM(${dayColRefs(0)})`, result: Number(w.totals.base) || 0 };
      row.getCell(COL_TOTAL_HORAS).value = { formula: `SUM(${dayColRefs(1)})`, result: Number(w.totals.overtimeHours) || 0 };
      row.getCell(COL_TOTAL_EXTRAS).value = { formula: `SUM(${dayColRefs(2)})`, result: Number(w.totals.extras) || 0 };
      // Total $ se escribe más abajo, después de la celda de tarifa HE.
      row.getCell(COL_TOTAL_AMT).value = Number(w.totals.amount) || 0;
    } else if (isHE) {
      // Asistencia: las jornadas son los días con ✓ y las horas se suman.
      row.getCell(COL_TOTAL_QTY).value = { formula: `COUNTA(${dayColRefs(0)})`, result: Number(w.totals.jornadas) || 0 };
      row.getCell(COL_TOTAL_HORAS).value = { formula: `SUM(${dayColRefs(1)})`, result: Number(w.totals.overtimeHours) || 0 };
    } else if (useCombos) {
      // Total por combo: SUM hacia la derecha tomando solo las cols de ese combo.
      combos.forEach((cb, ci) => {
        const totQty = isHarvest
          ? [...w.byDate.values()].reduce((s, c) => s + (Number(c.byCombo?.get(cb.key)?.kilos) || 0), 0)
          : [...w.byDate.values()].reduce((s, c) => s + (Number(c.byTier?.get(cb.key)?.qty) || 0), 0);
        row.getCell(COL_TOTAL_QTY_BY_COMBO[ci]).value = { formula: `SUM(${dayColRefs(ci)})`, result: totQty };
      });
      if (COL_TOTAL_AMT) {
        // Total $: suma de los subtotales por día.
        row.getCell(COL_TOTAL_AMT).value = { formula: `SUM(${dayColRefs(combos.length)})`, result: Number(w.totals.amount) || 0 };
      }
    } else if (isHarvest || isPiecework) {
      row.getCell(COL_TOTAL_QTY).value = { formula: `SUM(${dayColRefs(0)})`, result: Number(w.totals.qty) || 0 };
      if (COL_TOTAL_AMT) row.getCell(COL_TOTAL_AMT).value = Number(w.totals.amount) || 0;
    } else if (showAmounts) {
      row.getCell(COL_TOTAL_AMT).value = { formula: `SUM(${dayColRefs(0)})`, result: Number(w.totals.amount) || 0 };
    } else if (isStages) {
      // Las celdas del día llevan ✓, así que la cantidad va como valor.
      row.getCell(COL_TOTAL_QTY).value = Number(w.totals.qty) || 0;
    } else {
      row.getCell(COL_TOTAL_QTY).value = { formula: `COUNTA(${dayColRefs(0)})`, result: Number(w.totals.jornadas) || 0 };
    }

    // Formato de las celdas, incluidas las vacías, para que la grilla quede
    // completa.
    for (let col = COL_FIXED_START; col <= COL_LAST; col++) {
      const cell = row.getCell(col);
      cell.border = hairBorder;
      if (col < COL_FIRST_DAY) continue; // Trabajador/RUT
      if (checkCols.has(col)) {
        cell.alignment = { horizontal: "center" };
        continue;
      }
      const fmt = colFmt.get(col);
      if (fmt) cell.numFmt = fmt;
    }
  });

  // ────────────────────────────────────────────────────────────────────
  // Fila Total día (pie).
  // ────────────────────────────────────────────────────────────────────
  const TOTAL_ROW = DATA_END_ROW + 1;
  const totalRow = ws.getRow(TOTAL_ROW);
  totalRow.getCell(COL_FIXED_START).value = "Total día";
  const sumDown = (col) => {
    const c = colLetter(col);
    return `SUM(${c}${DATA_START_ROW}:${c}${DATA_END_ROW})`;
  };
  for (let col = COL_FIRST_DAY; col <= COL_LAST; col++) {
    if (checkCols.has(col)) continue; // las de ✓ se cuentan en la fila Personas
    totalRow.getCell(col).value = { formula: sumDown(col), result: 0 };
  }
  // Trato por etapas sin montos: los días llevan ✓, así que la cantidad del
  // día va como valor, igual que en la pantalla.
  if (isStages && hideAmounts) {
    dates.forEach((d, di) => {
      totalRow.getCell(COL_FIRST_DAY + di * cellsPerDay).value = Number(dayStats.get(d)?.qty) || 0;
    });
  }

  // Estilo de la fila de totales.
  for (let col = COL_FIXED_START; col <= COL_LAST; col++) {
    const cell = totalRow.getCell(col);
    cell.font = { bold: true };
    cell.fill = TOTAL_FILL;
    cell.border = thinBorder;
    if (col < COL_FIRST_DAY) continue;
    if (checkCols.has(col)) {
      cell.alignment = { horizontal: "center" };
      if (typeof cell.value === "number") cell.numFmt = "#,##0";
      continue;
    }
    const fmt = footFmt(col);
    if (fmt) cell.numFmt = fmt;
  }

  // ────────────────────────────────────────────────────────────────────
  // Fila Personas (solo asistencia): cuántas trabajaron cada día.
  // ────────────────────────────────────────────────────────────────────
  if (hideAmounts) {
    const peopleRow = ws.getRow(TOTAL_ROW + 1);
    peopleRow.getCell(COL_FIXED_START).value = "Personas";
    dates.forEach((d, di) => {
      const cell = peopleRow.getCell(COL_FIRST_DAY + di * cellsPerDay);
      cell.value = Number(dayStats.get(d)?.people) || 0;
      cell.numFmt = "#,##0";
      cell.alignment = { horizontal: "center" };
    });
    for (let col = COL_FIXED_START; col <= COL_LAST; col++) {
      const cell = peopleRow.getCell(col);
      cell.font = { bold: true };
      cell.fill = TOTAL_FILL;
      cell.border = thinBorder;
    }
  }

  // ────────────────────────────────────────────────────────────────────
  // Tarifa HE editable (solo tratoHE con montos).
  // ────────────────────────────────────────────────────────────────────
  if (isHE && showAmounts) {
    const COL_HE_RATE = COL_FIXED_START + 1;
    const HE_RATE_ROW = TOTAL_ROW + 2;
    const heRateRow = ws.getRow(HE_RATE_ROW);
    heRateRow.getCell(COL_FIXED_START).value = "Tarifa HE $/hora";
    heRateRow.getCell(COL_FIXED_START).font = { bold: true, italic: true };
    heRateRow.getCell(COL_HE_RATE).value = Number(labor?.overtimeRate) || 3500;
    heRateRow.getCell(COL_HE_RATE).numFmt = '"$"#,##0';
    heRateRow.getCell(COL_HE_RATE).fill = PRICE_FILL;
    heRateRow.getCell(COL_HE_RATE).border = thinBorder;

    const heRef = `$${colLetter(COL_HE_RATE)}$${HE_RATE_ROW}`;
    workers.forEach((w, wi) => {
      const rowNum = DATA_START_ROW + wi;
      const baseRef = `${colLetter(COL_TOTAL_BASE)}${rowNum}`;
      const hoursRef = `${colLetter(COL_TOTAL_HORAS)}${rowNum}`;
      const extrasRef = `${colLetter(COL_TOTAL_EXTRAS)}${rowNum}`;
      ws.getRow(rowNum).getCell(COL_TOTAL_AMT).value = {
        formula: `${baseRef}+${hoursRef}*${heRef}+${extrasRef}`,
        result: Number(w.totals.amount) || 0,
      };
    });
    // Pie: suma de los Total $ por trabajador.
    totalRow.getCell(COL_TOTAL_AMT).value = { formula: sumDown(COL_TOTAL_AMT), result: 0 };

    const note = ws.getRow(HE_RATE_ROW + 1);
    note.getCell(COL_FIXED_START).value = "↑ Edita la tarifa HE para recalcular los Total $.";
    note.getCell(COL_FIXED_START).font = { italic: true, color: { argb: "FF666666" }, size: 10 };
  }

  // ────────────────────────────────────────────────────────────────────
  // Anchos y paneles fijos.
  // ────────────────────────────────────────────────────────────────────
  ws.getColumn(1).width = 6; // col A = mitad
  ws.getColumn(COL_FIXED_START).width = 30; // Trabajador
  if (showRut) ws.getColumn(COL_RUT).width = 14; // RUT
  for (let i = COL_FIRST_DAY; i <= COL_LAST; i++) {
    ws.getColumn(i).width = 12;
  }

  // Fija las columnas A, Trabajador y RUT y el encabezado completo.
  ws.views = [{
    state: "frozen",
    xSplit: COL_LAST_FIXED,
    ySplit: PRICE_HEADER_ROW || HEADER_ROW_2 || HEADER_ROW,
  }];

  return wb;
}

// Arma el libro y lo descarga.
export async function writeLaborWorkerGridXlsx({ xlsxFilename, ...args }) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = buildLaborWorkerGridWorkbook(ExcelJS, args);
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = xlsxFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
