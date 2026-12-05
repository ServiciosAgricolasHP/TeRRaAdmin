import { fmtCurrency } from "./format";
import { leaderOf, splitBankAndCash } from "./payroll";

// Sacar personas de una nómina pendiente: el ✕ de una persona y "✕ Sacar
// grupo". La nómina recuerda a quienes se sacaron (`removedWorkerKeys`), así
// Recalcular y "✎ Editar ciclos" no los vuelven a traer, y "+ Agregar persona"
// los vuelve a admitir.

// Las claves con que la nómina recuerda a una persona: su ficha y su RUT.
export function workerKeysOf(item) {
  return [...new Set([item?.workerId, item?.rut].filter(Boolean))];
}

// `removedWorkerKeys` después de sacar `removedItems`.
export function withRemovedKeys(prev, removedItems) {
  return [...new Set([...(prev || []), ...(removedItems || []).flatMap(workerKeysOf)])];
}

// `removedWorkerKeys` sin las claves de quienes están en `items`, o null si
// no cambia: quien vuelve a la nómina deja de estar sacado.
export function withoutReadmitted(prev, items) {
  const back = new Set((items || []).flatMap(workerKeysOf));
  const list = prev || [];
  const next = list.filter((k) => !back.has(k));
  return next.length === list.length ? null : next;
}

// Si una persona (un item o lo que suma de sus jornadas, con `workerId` y
// `rut`) se sacó de la nómina.
export function isRemovedWorker(x, removedKeys) {
  const keys = removedKeys instanceof Set ? removedKeys : new Set(removedKeys || []);
  return keys.has(x?.workerId) || keys.has(x?.rut);
}

const sumOf = (list) => list.reduce((s, it) => s + (Number(it.amount) || 0), 0);

// Lo que saca "✕ Sacar grupo" del grupo `leader` (`leaderOf`): todas sus
// personas, por transferencia y en efectivo, menos quienes ya cobraron el
// efectivo (`cashPaidRuts`), que se quedan. `leavesEmpty` si no quedaría
// nadie en la nómina.
export function groupRemovalOf(items, leader, cashPaidRuts) {
  const list = items || [];
  const paid = new Set(cashPaidRuts || []);
  const members = list.filter((it) => leaderOf(it) === leader);
  const remove = members.filter((it) => !paid.has(it.rut));
  const keep = members.filter((it) => paid.has(it.rut));
  const { bank, cash } = splitBankAndCash(remove);
  return {
    leader,
    remove,
    keep,
    bank: { count: bank.length, total: sumOf(bank) },
    cash: { count: cash.length, total: sumOf(cash) },
    total: sumOf(remove),
    leavesEmpty: remove.length > 0 && remove.length === list.length,
  };
}

const people = (n) => `${n} ${n === 1 ? "persona" : "personas"}`;

// Por qué no se puede sacar el grupo, o null.
export function groupRemovalBlock(plan) {
  if (!plan.remove.length) {
    return plan.keep.length ? "Todo el grupo ya cobró su efectivo: no hay a quién sacar." : "El grupo ya no está en la nómina.";
  }
  if (plan.leavesEmpty) return "Ese grupo es toda la nómina: para sacar a todos, elimina la nómina.";
  return null;
}

// La confirmación de "✕ Sacar grupo".
export function groupRemovalMessage(plan) {
  const parts = [
    plan.bank.count ? `${plan.bank.count} por transferencia (${fmtCurrency(plan.bank.total)})` : "",
    plan.cash.count ? `${plan.cash.count} en efectivo (${fmtCurrency(plan.cash.total)})` : "",
  ].filter(Boolean);
  const lines = [
    `¿Sacar el grupo ${plan.leader} de esta nómina?`,
    `${people(plan.remove.length)}: ${parts.join(" y ")}${parts.length > 1 ? `, en total ${fmtCurrency(plan.total)}` : ""}.`,
    `Se liberan sus jornadas y se devuelven sus anticipos y bonos. Recalcular no las vuelve a traer; cada una se puede volver a sumar con "+ Agregar persona".`,
  ];
  if (plan.keep.length) {
    lines.push(`${people(plan.keep.length)} ya ${plan.keep.length === 1 ? "cobró" : "cobraron"} su efectivo y se ${plan.keep.length === 1 ? "queda" : "quedan"} en la nómina.`);
  }
  return lines.join("\n\n");
}
