// Informe de deudas de una contraparte: lo que se le debe y su historia, con
// los pagos y abonos de cada documento. Como el informe general, solo lo que
// se paga (sin cheques recibidos).
import {
  counterpartyKey,
  counterpartyNamer,
  directionOf,
  isOpen,
  remainingOf,
  partialPaidOf,
  paidTotalOf,
  extraOf,
  splitVat,
  buildPaymentReport,
} from "./commitments";

const isOut = (c) => directionOf(c.kind) === "out";

const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const byDueThenN = (a, b) => compare(a.dueDate, b.dueDate) || (a.installment?.n || 0) - (b.installment?.n || 0);

const inRange = (date, from, to) => !!date && (!from || date >= from) && (!to || date <= to);

// Las contrapartes de lo que se paga, para elegir una en el informe: una por
// nombre (las variantes que solo cambian en mayúsculas, tildes o puntuación
// van juntas, con la forma más usada). Primero las que tienen algo pendiente y
// después las demás, cada grupo por nombre. `pending` es lo que falta pagarle
// y `open`, cuántos documentos.
export function counterpartyChoices(items) {
  const out = items.filter(isOut);
  const nameOf = counterpartyNamer(out);
  const byKey = new Map();
  for (const c of out) {
    const key = counterpartyKey(c.counterparty);
    if (!byKey.has(key)) byKey.set(key, { key, name: nameOf(key), pending: 0, open: 0 });
    if (!isOpen(c)) continue;
    const entry = byKey.get(key);
    entry.open += 1;
    entry.pending += remainingOf(c);
  }
  return [...byKey.values()].sort((a, b) => Number(b.open > 0) - Number(a.open > 0) || a.name.localeCompare(b.name, "es"));
}

// El día en que se cerró un documento: el de pago o, si se anuló, su
// vencimiento.
export const closedOn = (c) => (c.status === "paid" ? c.paidAt || c.dueDate : c.dueDate);

// Lo que se le pagó a un documento: todo, con el interés, si está pagado; si
// no, lo abonado.
export const paidOfDoc = (c) => (c.status === "paid" ? paidTotalOf(c) : partialPaidOf(c));

// Lo que se pagó al marcarlo pagado: lo pagado menos los abonos. Un documento
// que cerraron sus abonos no tiene ese pago.
export const finalPaymentOf = (c) => (c.status === "paid" ? Math.max(0, paidTotalOf(c) - partialPaidOf(c)) : 0);

// Los pagos y abonos de `docs`, por fecha. Cada abono va una vez: el que se
// hizo a toda la deuda y se repartió entre sus cuotas (`groupId`) suma sus
// partes y lleva todas las cuotas en `docs`. Un documento pagado suma además
// lo que se pagó al marcarlo pagado (`payment`), con su interés en `extra`.
export function paymentMovements(docs) {
  const moves = new Map();
  for (const c of docs) {
    for (const p of c.partialPayments || []) {
      const id = p.groupId ? `g:${p.groupId}` : `p:${c.id}:${p.id}`;
      if (!moves.has(id)) {
        moves.set(id, { id, type: p.groupId ? "groupPartial" : "partial", date: p.date || "", amount: 0, extra: 0, notes: p.notes || "", docs: [] });
      }
      const move = moves.get(id);
      move.amount += Number(p.amount) || 0;
      move.docs.push(c);
    }
    const final = finalPaymentOf(c);
    if (final > 0) moves.set(`f:${c.id}`, { id: `f:${c.id}`, type: "payment", date: closedOn(c), amount: final, extra: extraOf(c), notes: "", docs: [c] });
  }
  const list = [...moves.values()];
  for (const move of list) move.docs.sort(byDueThenN);
  return list.sort((a, b) => compare(a.date, b.date) || byDueThenN(a.docs[0], b.docs[0]));
}

// Monto, abonado, lo que falta y su IVA de una lista de documentos abiertos.
function openSums(list) {
  const sum = { count: 0, amount: 0, partial: 0, remaining: 0, vat: 0 };
  for (const c of list) {
    sum.count += 1;
    sum.amount += Number(c.amount) || 0;
    sum.partial += partialPaidOf(c);
    sum.remaining += remainingOf(c);
    sum.vat += splitVat(remainingOf(c), c).vat;
  }
  return sum;
}

// El informe de la contraparte `key` (su `counterpartyKey`): lo mismo que el
// informe general (`buildPaymentReport`, con su resumen, el balance de cada
// deuda y lo pendiente, cortado en `dueUntil`), con el nombre más usado en
// todos sus documentos, y además su historia entre `from` y `to` (vacíos, sin
// límite): los documentos pagados o anulados en el período (`history`, por el
// día en que se cerraron) y los pagos y abonos hechos en él (`movements`). Lo
// pendiente sale siempre entero, sin importar el período. `later` son los
// pendientes que vencen después de `dueUntil`, que no van en `detail`.
export function buildCounterpartyReport(items, { today, key, from = "", to = "", dueUntil = "" }) {
  const out = items.filter(isOut);
  const name = counterpartyNamer(out)(key);
  const docs = out.filter((c) => counterpartyKey(c.counterparty) === key).map((c) => ({ ...c, counterparty: name }));
  const report = buildPaymentReport(docs, { today, dueUntil });
  const inDetail = new Set(report.detail.map((c) => c.id));
  const later = report.pending.filter((c) => !inDetail.has(c.id));
  const history = docs
    .filter((c) => !isOpen(c) && inRange(closedOn(c), from, to))
    .sort((a, b) => compare(closedOn(a), closedOn(b)) || byDueThenN(a, b));
  const movements = paymentMovements(docs).filter((m) => inRange(m.date, from, to));
  const paidDocs = history.filter((c) => c.status === "paid");
  return {
    ...report,
    key,
    name,
    from,
    to,
    later,
    history,
    movements,
    sums: {
      pending: openSums(report.pending),
      later: openSums(later),
      history: {
        amount: paidDocs.reduce((s, c) => s + (Number(c.amount) || 0), 0),
        paid: history.reduce((s, c) => s + paidOfDoc(c), 0),
        extra: paidDocs.reduce((s, c) => s + extraOf(c), 0),
      },
      movements: {
        count: movements.length,
        total: movements.reduce((s, m) => s + m.amount, 0),
        extra: movements.reduce((s, m) => s + m.extra, 0),
      },
    },
  };
}
