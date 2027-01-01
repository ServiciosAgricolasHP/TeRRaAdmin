// La vista previa de una nómina de transporte: a quién propone pagarle el
// origen elegido (una quincena, un rango de fechas o todo lo pendiente) y, por
// cada transportista, su deuda con el desglose de los resúmenes que la forman.
//
// El origen elige a quién se le paga; cuánto se le paga lo decide su deuda
// entera, que puede venir de resúmenes más antiguos que los del origen. Así la
// plata, que se reparte del resumen más antiguo al más nuevo
// (`carrierPayment.js`), nunca aterriza en un resumen que la fila no nombra.
//
// A las filas del origen se les suman las de los transportistas agregados a
// mano, uno por uno, que es la única forma de armar la nómina sin origen.

import { hasBankAccount } from "./carrierBank";
import { carrierDebtOf, openSummariesOf, splitPayment } from "./carrierPayment";
import { paymentSplit } from "./transportPayments";

const NONE = [];
const NO_EDIT = {};
const NO_IDS = new Set();
const NO_NAMES = new Map();

// Los ids como conjunto, vengan como conjunto o como lista.
const idSet = (ids) => (ids instanceof Set ? ids : new Set(ids || NONE));

// Los resúmenes abiertos de cada transportista, del más antiguo al más nuevo.
export function openSummariesByCarrier(payments = NONE) {
  const byCarrier = new Map();
  for (const p of payments) {
    if (!p?.carrierId) continue;
    if (!byCarrier.has(p.carrierId)) byCarrier.set(p.carrierId, []);
    byCarrier.get(p.carrierId).push(p);
  }
  for (const [id, list] of byCarrier) byCarrier.set(id, openSummariesOf(list));
  return byCarrier;
}

// Si el período de un resumen toca el rango. Uno sin período entra siempre:
// no se puede dejar fuera por una fecha que no tiene.
function touchesRange(p, from, to) {
  const start = p.periodFrom || p.periodTo || "";
  const end = p.periodTo || p.periodFrom || "";
  if (!start || !end) return true;
  if (from && end < from) return false;
  if (to && start > to) return false;
  return true;
}

// Los resúmenes abiertos que el origen pone sobre la mesa. Todo lo pendiente
// los trae todos, menos los de las quincenas que se dejaron fuera y, si se
// dejaron fuera los sueltos, los que no están en ninguna.
export function sourceSummariesOf(payments = NONE, source = {}) {
  // Uno por uno no pone a nadie sobre la mesa: las filas son las que se
  // agregan a mano.
  if (source.kind === "manual") return NONE;
  const open = payments.filter((p) => p?.status !== "paid");
  if (source.kind === "fortnights") {
    const ids = new Set(source.fortnightIds || NONE);
    return open.filter((p) => p.payrollId && ids.has(p.payrollId));
  }
  if (source.kind === "range") {
    return open.filter((p) => touchesRange(p, source.from || "", source.to || ""));
  }
  const excluded = new Set(source.excludedFortnightIds || NONE);
  return open.filter((p) => (p.payrollId ? !excluded.has(p.payrollId) : !source.excludeLoose));
}

// Los grupos que forman lo pendiente: las quincenas que aparecen en él y si
// además hay resúmenes sueltos. Son los que se pueden dejar fuera de todo lo
// pendiente.
export function pendingGroupsOf(payments = NONE) {
  const open = payments.filter((p) => p?.status !== "paid");
  return {
    fortnightIds: [...new Set(open.filter((p) => p.payrollId).map((p) => p.payrollId))],
    hasLoose: open.some((p) => !p.payrollId),
  };
}

// La fila que propone la nómina para un transportista: cuánto debe, con qué
// resúmenes se forma esa deuda y cómo se le paga.
//
// La forma de pago nace en transferencia y, sin datos bancarios, en cheque: así
// nadie queda fuera de la nómina por no tener cuenta. Cada resumen del
// desglose dice de qué quincena sale (`fortnightName`, vacío si está suelto),
// si venía del origen (`inSource`) y si sus abonos ya lo cubren (`settled`),
// que es un resumen al que la nómina no le paga nada: lo que le falta es la
// marca de pagado, que se pone desde el resumen.
//
// La fila nace pagando todos sus resúmenes; de cuáles paga y con cuánta plata
// se encarga `editedRow`.
export function draftRowOf(carrier, summaries = NONE, sourceIds = new Set(), fortnightNames = NO_NAMES) {
  const open = openSummariesOf(summaries);
  const debt = carrierDebtOf(open);
  return {
    carrierId: carrier.id,
    alias: carrier.alias || carrier.name || "",
    carrierName: carrier.name || carrier.alias || "",
    method: hasBankAccount(carrier.bank) ? "bank" : "cheque",
    bank: carrier.bank || null,
    debt,
    amount: debt,
    summaries: open.map((p) => {
      const { pending, paid, total } = paymentSplit(p);
      return {
        id: p.id,
        periodFrom: p.periodFrom || null,
        periodTo: p.periodTo || null,
        fortnightId: p.payrollId || null,
        fortnightName: (p.payrollId && fortnightNames.get(p.payrollId)) || "",
        total,
        paid,
        pending,
        settled: pending === 0,
        inSource: sourceIds.has(p.id),
      };
    }),
  };
}

// Las filas que propone el origen más las de los transportistas agregados a
// mano (`added`), por alias del transportista.
//
// Una fila agregada a mano trae todos sus resúmenes como elegidos y se marca
// `added`: los puso la persona, así que ninguno es un resumen "fuera de lo
// elegido" y sacarla la quita de la nómina en vez de dejarla para volver a
// traer.
//
// Queda fuera quien no debe nada: son los resúmenes en $0 de los transportistas
// propios, que se registran para tener la vuelta anotada y no se cobran.
export function draftRowsOf({ payments = NONE, carriers = NONE, source = {}, added = NO_IDS, fortnights = NONE } = {}) {
  const addedIds = idSet(added);
  const fortnightNames = new Map(fortnights.map((f) => [f.id, f.name || ""]));
  const fromSource = sourceSummariesOf(payments, source);
  const sourceIds = new Set(fromSource.map((p) => p.id));
  const carrierIds = new Set(fromSource.map((p) => p.carrierId));
  const byCarrier = openSummariesByCarrier(payments);
  return carriers
    .filter((c) => carrierIds.has(c.id) || addedIds.has(c.id))
    .map((c) => {
      const summaries = byCarrier.get(c.id) || NONE;
      const byHand = addedIds.has(c.id) && !carrierIds.has(c.id);
      const picked = byHand ? new Set(summaries.map((p) => p.id)) : sourceIds;
      return { ...draftRowOf(c, summaries, picked, fortnightNames), added: byHand };
    })
    .filter((row) => row.debt > 0)
    .sort((a, b) => a.alias.localeCompare(b.alias));
}

// A quién se le puede sumar una fila: los transportistas que deben algo y
// todavía no están en la nómina, del que más debe al que menos. Cada uno dice
// cuánto debe, en cuántos resúmenes y si tiene cuenta para transferirle, que es
// lo que se mira al elegirlo.
export function addableCarriersOf({ payments = NONE, carriers = NONE, rows = NONE } = {}) {
  const inRows = new Set(rows.map((r) => r.carrierId));
  const byCarrier = openSummariesByCarrier(payments);
  return carriers
    .filter((c) => !inRows.has(c.id))
    .map((c) => {
      const open = byCarrier.get(c.id) || NONE;
      return {
        carrierId: c.id,
        alias: c.alias || c.name || "",
        name: c.name || "",
        debt: carrierDebtOf(open),
        summaryCount: open.length,
        hasAccount: hasBankAccount(c.bank),
      };
    })
    .filter((c) => c.debt > 0)
    .sort((a, b) => b.debt - a.debt || a.alias.localeCompare(b.alias));
}

// La fila como queda con lo editado encima: los resúmenes que saca, el monto,
// la forma de pago y los datos del cheque.
//
// Los resúmenes tildados son los que paga, y su monto nace siendo lo que suman
// (`payable`). Bajarlo lo convierte en un abono sobre ese grupo, que se reparte
// del más antiguo al más nuevo: cada resumen dice cuánta plata le toca
// (`applied`), así la fila muestra dónde aterriza antes de pagarla. Un monto
// mayor queda marcado (`over`) en vez de topado mientras se escribe, que haría
// saltar el campo; con uno así la nómina no se guarda.
//
// `paymentIds` nombra los resúmenes que paga cuando se sacó alguno; vacío
// significa toda su deuda, que es como se guarda la fila. `allPicked` dice si
// quedaron todos, porque una fila a la que le sacaron todos también los nombra
// vacíos y esa no se puede guardar: no paga nada.
export function editedRow(row, edit = NO_EDIT) {
  const excluded = new Set(edit.excludedPaymentIds || NONE);
  const summaries = row.summaries || NONE;
  const picked = summaries.filter((s) => !excluded.has(s.id));
  const payable = picked.reduce((sum, s) => sum + s.pending, 0);
  const amount = edit.amount === undefined ? payable : Math.max(0, edit.amount);
  const { applications } = splitPayment(amount, picked);
  const appliedOf = new Map(applications.map((a) => [a.paymentId, a.amount]));
  const allPicked = picked.length === summaries.length;
  return {
    ...row,
    method: edit.method || row.method,
    cheque: edit.cheque || null,
    amount,
    payable,
    over: amount > payable,
    allPicked,
    paymentIds: allPicked ? [] : picked.map((s) => s.id),
    summaries: summaries.map((s) => ({ ...s, picked: !excluded.has(s.id), applied: appliedOf.get(s.id) || 0 })),
  };
}

// El período que cubre la nómina: del comienzo más antiguo al fin más nuevo de
// los resúmenes que paga. Es referencial, como el de las quincenas.
export function periodOfRows(rows = NONE) {
  const days = [];
  for (const row of rows) {
    for (const s of (row.summaries || NONE).filter((x) => x.picked !== false)) {
      if (s.periodFrom) days.push(s.periodFrom);
      if (s.periodTo) days.push(s.periodTo);
    }
  }
  if (days.length === 0) return { periodFrom: null, periodTo: null };
  days.sort();
  return { periodFrom: days[0], periodTo: days[days.length - 1] };
}

// El total de la nómina, con cuánto y a cuántos va por cada forma de pago,
// desde las filas que quedaron elegidas y con los montos ya editados.
export function rowsTotals(rows = NONE) {
  const sum = (list) => list.reduce((s, r) => s + Math.max(0, Math.round(Number(r.amount) || 0)), 0);
  const bank = rows.filter((r) => r.method === "bank");
  const cheque = rows.filter((r) => r.method === "cheque");
  return {
    total: sum(rows),
    bankTotal: sum(bank),
    chequeTotal: sum(cheque),
    bankCount: bank.length,
    chequeCount: cheque.length,
    carrierCount: rows.length,
  };
}
