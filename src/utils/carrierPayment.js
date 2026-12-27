// El reparto de un pago a un transportista sobre sus resúmenes: del más
// antiguo al más nuevo, cerrando los que alcanza a cubrir enteros y abonando en
// el primero que no. Lo usa la nómina de transporte (`carrierPayrolls`) para
// saber, antes de pagar, a qué resumen va cada peso, y después para revertirlo.

import { millisOf } from "./syncedList";
import { paymentSplit } from "./transportPayments";

const NONE = [];

// Del más antiguo al más nuevo: por `periodFrom`, con `periodTo` y después
// `createdAt` para desempatar. Los que no tienen período van al final, porque
// su fecha no se puede comparar con la de los demás.
export function compareOldestFirst(a, b) {
  if (a.periodFrom && b.periodFrom && a.periodFrom !== b.periodFrom) {
    return a.periodFrom < b.periodFrom ? -1 : 1;
  }
  if (!!a.periodFrom !== !!b.periodFrom) return a.periodFrom ? -1 : 1;
  if (a.periodTo && b.periodTo && a.periodTo !== b.periodTo) {
    return a.periodTo < b.periodTo ? -1 : 1;
  }
  return millisOf(a.createdAt) - millisOf(b.createdAt);
}

// Los resúmenes abiertos del transportista, del más antiguo al más nuevo. Uno
// pagado está cerrado y no entra.
export function openSummariesOf(payments = NONE) {
  return payments.filter((p) => p?.status !== "paid").sort(compareOldestFirst);
}

// Lo que el transportista debe: la suma de lo que falta de sus resúmenes
// abiertos. Es el monto que propone su fila en la nómina.
export function carrierDebtOf(payments = NONE) {
  return openSummariesOf(payments).reduce((s, p) => s + paymentSplit(p).pending, 0);
}

// A qué resumen va cada peso de un pago, sobre una lista `[{ id, pending }]` ya
// ordenada del más antiguo al más nuevo: cierra los que alcanza a cubrir
// enteros (`settle`) y, en el primero que no alcanza, deja el resto como abono
// y se detiene.
//
// Un resumen sin nada pendiente no recibe nada y tampoco se cierra: lo que le
// falta es la marca de pagado, que se pone desde el resumen. La nómina solo
// toca lo que paga.
//
// Devuelve también `leftover`, lo que sobró del pago: la nómina no deja pagar
// más de lo que se debe, así que un sobrante avisa que el monto no corresponde
// a la deuda con la que se armó.
export function splitPayment(amount, pendings = NONE) {
  const applications = [];
  let left = Math.max(0, Math.round(Number(amount) || 0));
  for (const { id, pending } of pendings) {
    if (left <= 0) break;
    if (pending <= 0) continue;
    const applied = Math.min(left, pending);
    applications.push({
      paymentId: id,
      amount: applied,
      kind: applied === pending ? "settle" : "abono",
    });
    left -= applied;
  }
  return { applications, leftover: left };
}

// El reparto de un pago sobre los resúmenes de un transportista, con lo que le
// falta a cada uno (`paymentSplit`) y del más antiguo al más nuevo. Quien quiere
// pagar solo algunos le pasa esos.
export function applyCarrierPayment(amount, payments = NONE) {
  return splitPayment(
    amount,
    openSummariesOf(payments).map((p) => ({ id: p.id, pending: paymentSplit(p).pending })),
  );
}

// Cómo va el pago de una nómina, derivado siempre de sus filas: cuántas se
// pagaron, cuánto queda y qué falta entregar. Las de transferencia salen todas
// juntas; las de cheque se marcan entregadas una a una.
export function carrierPayrollProgress(items = NONE) {
  const rows = items.filter(Boolean);
  const paid = rows.filter((it) => it.paidAt);
  const bank = rows.filter((it) => it.method === "bank");
  const sum = (list) => list.reduce((s, it) => s + (Math.round(Number(it.amount)) || 0), 0);
  const bankPending = bank.filter((it) => !it.paidAt);
  return {
    paidCount: paid.length,
    paidTotal: sum(paid),
    pendingCount: rows.length - paid.length,
    pendingTotal: sum(rows.filter((it) => !it.paidAt)),
    allPaid: rows.length > 0 && paid.length === rows.length,
    bankPending,
    bankPaid: bank.length > 0 && bankPending.length === 0,
    chequePending: rows.filter((it) => it.method === "cheque" && !it.paidAt),
  };
}
