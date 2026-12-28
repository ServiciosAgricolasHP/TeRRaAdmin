// La revisión de una nómina de transporte: lo que conviene mirar antes de
// guardarla. Corre sobre lo que la pantalla ya tiene cargado y no escribe nada.
//
// Un hallazgo rojo no deja guardar, porque la fila no se puede pagar como está;
// uno naranja avisa y deja seguir. Los niveles son los mismos de la revisión de
// la nómina de trabajadores, para que signifiquen lo mismo en las dos.

import { SEVERITY } from "./payrollChecks/checkContext";
import { fmtCurrency } from "./format";
import { isUnpricedTrip } from "./unpricedTrips";

const NONE = [];

const plural = (n, singular, pluralWord) => `${n} ${n === 1 ? singular : pluralWord}`;

// La cuenta de una fila, para compararla con la de otra o con la de antes.
const accountKeyOf = (bank) => `${bank?.bankCode || ""}|${bank?.accountNumber || ""}`;
const hasAccount = (bank) => !!(bank?.accountNumber && bank?.bankCode && bank?.holderRut);
const accountText = (bank) => `${bank?.accountNumber || "sin cuenta"} (banco ${bank?.bankCode || "?"})`;

// Lo que la fila puede pagar: lo que suman los resúmenes que paga. Una fila que
// los paga todos puede pagar toda la deuda del transportista.
const payableOf = (r) => Number(r.payable ?? r.debt) || 0;

// Los resúmenes que la fila paga: los que quedaron tildados en su desglose.
const pickedOf = (r) => (r.summaries || NONE).filter((s) => s.picked !== false);

// Una fila de transferencia sin cuenta no puede entrar al archivo del banco.
function missingAccount(ctx) {
  return ctx.rows
    .filter((r) => r.method === "bank" && !hasAccount(r.bank))
    .map((r) => ({
      carrierId: r.carrierId,
      alias: r.alias,
      detail: "No tiene cuenta para transferirle: págale con cheque o completa los datos en su ficha.",
    }));
}

// Una fila a la que le destildaron todos sus resúmenes no paga nada.
function noPicked(ctx) {
  return ctx.rows
    .filter((r) => (r.summaries || NONE).length > 0 && pickedOf(r).length === 0)
    .map((r) => ({
      carrierId: r.carrierId,
      alias: r.alias,
      detail: "No le quedó ningún resumen tildado: elige al menos uno o sácalo de la nómina.",
    }));
}

// La nómina paga deuda, así que no puede pagar más de la que hay.
function overPaid(ctx) {
  return ctx.rows
    .filter((r) => Number(r.amount) > payableOf(r))
    .map((r) => ({
      carrierId: r.carrierId,
      alias: r.alias,
      detail: `Le paga ${fmtCurrency(r.amount)} y los resúmenes que paga suman ${fmtCurrency(payableOf(r))}.`,
    }));
}

// Una fila que paga un resumen y deja fuera otro más antiguo. La plata de un
// transportista se reparte del resumen más antiguo al más nuevo, así que saltarse
// uno es a propósito y conviene verlo antes de guardar.
function skipsOlder(ctx) {
  const found = [];
  for (const r of ctx.rows) {
    const summaries = r.summaries || NONE;
    let last = -1;
    summaries.forEach((s, i) => {
      if (s.picked !== false) last = i;
    });
    const skipped = summaries.filter((s, i) => s.picked === false && s.pending > 0 && i < last);
    if (skipped.length === 0) continue;
    const total = skipped.reduce((sum, s) => sum + s.pending, 0);
    found.push({
      carrierId: r.carrierId,
      alias: r.alias,
      detail: `Deja fuera ${plural(skipped.length, "resumen más antiguo", "resúmenes más antiguos")} que los que paga: ${fmtCurrency(total)} que siguen pendientes.`,
    });
  }
  return found;
}

// La cuenta cambió desde la última nómina que le transfirió.
function accountChanged(ctx) {
  const found = [];
  for (const r of ctx.rows) {
    if (r.method !== "bank" || !hasAccount(r.bank)) continue;
    const previous = ctx.lastBankItemOf(r.carrierId);
    if (!previous || !hasAccount(previous.item.bank)) continue;
    if (accountKeyOf(previous.item.bank) === accountKeyOf(r.bank)) continue;
    found.push({
      carrierId: r.carrierId,
      alias: r.alias,
      detail: `Antes (${previous.payroll.name || "nómina anterior"}): ${accountText(previous.item.bank)}. Ahora: ${accountText(r.bank)}.`,
    });
  }
  return found;
}

// Dos transportistas que cobran en la misma cuenta.
function sharedAccount(ctx) {
  const byAccount = new Map();
  for (const r of ctx.rows) {
    if (r.method !== "bank" || !hasAccount(r.bank)) continue;
    const key = accountKeyOf(r.bank);
    if (!byAccount.has(key)) byAccount.set(key, []);
    byAccount.get(key).push(r);
  }
  const found = [];
  for (const [key, list] of byAccount) {
    if (list.length < 2) continue;
    const [bankCode, accountNumber] = key.split("|");
    found.push({
      carrierId: list[0].carrierId,
      alias: list.map((r) => r.alias).join(", "),
      detail: `Todos cobran en la cuenta ${accountNumber} (banco ${bankCode}).`,
    });
  }
  return found;
}

// Vueltas en $0 dentro de los resúmenes que la nómina paga: el total que les
// cobra queda corto.
function unpricedTrips(ctx) {
  const found = [];
  for (const r of ctx.rows) {
    const tripIds = new Set();
    for (const s of pickedOf(r)) {
      for (const id of ctx.paymentsById.get(s.id)?.tripIds || NONE) tripIds.add(id);
    }
    const sinPrecio = [...tripIds].map((id) => ctx.tripsById.get(id)).filter((t) => t && isUnpricedTrip(t));
    if (sinPrecio.length === 0) continue;
    found.push({
      carrierId: r.carrierId,
      alias: r.alias,
      detail: `${plural(sinPrecio.length, "vuelta", "vueltas")} sin precio en lo que se le paga: el total queda corto.`,
    });
  }
  return found;
}

export const CARRIER_PAYROLL_CHECKS = [
  {
    id: "missingAccount",
    severity: SEVERITY.red,
    title: "Sin datos bancarios",
    run: missingAccount,
  },
  {
    id: "noPicked",
    severity: SEVERITY.red,
    title: "Sin resúmenes elegidos",
    run: noPicked,
  },
  {
    id: "overPaid",
    severity: SEVERITY.red,
    title: "Paga más de lo que se debe",
    run: overPaid,
  },
  {
    id: "skipsOlder",
    severity: SEVERITY.orange,
    title: "Deja un resumen más antiguo sin pagar",
    run: skipsOlder,
  },
  {
    id: "accountChanged",
    severity: SEVERITY.orange,
    title: "La cuenta cambió",
    run: accountChanged,
  },
  {
    id: "sharedAccount",
    severity: SEVERITY.orange,
    title: "Dos transportistas en la misma cuenta",
    run: sharedAccount,
  },
  {
    id: "unpricedTrips",
    severity: SEVERITY.orange,
    title: "Vueltas sin precio",
    run: unpricedTrips,
  },
];

// Las revisiones con algo encontrado, los rojos primero. `payrolls` son las
// nóminas anteriores, de la más nueva a la más vieja (`listCarrierPayrolls`).
export function carrierPayrollChecks({ rows = NONE, payrolls = NONE, payments = NONE, trips = NONE } = {}) {
  const ctx = {
    rows,
    paymentsById: new Map(payments.map((p) => [p.id, p])),
    tripsById: new Map(trips.map((t) => [t.id, t])),
    // La última nómina que le transfirió a ese transportista, con su fila.
    lastBankItemOf(carrierId) {
      for (const payroll of payrolls) {
        const item = (payroll.items || NONE).find((it) => it.carrierId === carrierId && it.method === "bank");
        if (item) return { payroll, item };
      }
      return null;
    },
  };
  return CARRIER_PAYROLL_CHECKS.map((check) => ({ ...check, items: check.run(ctx) })).filter(
    (check) => check.items.length > 0,
  );
}

// Lo que impide guardar.
export const blockingOf = (found = NONE) => found.filter((c) => c.severity === SEVERITY.red);
