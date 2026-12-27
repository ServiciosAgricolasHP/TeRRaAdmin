// Ayudas de las quincenas: el rango compacto del encabezado, el texto para
// confirmar el pago de un resumen y el orden por período.

import { fmtCurrency } from "../../utils/format";
import { millisOf } from "../../utils/syncedList";
import { paymentSplit } from "../../utils/transportPayments";

// "2026-04-16" → "16-04-26". Así el rango del encabezado de cada quincena va en
// dos líneas (~55 px) y el ancho de la columna lo decide el nombre, que se
// envuelve; en ISO y en una línea ocuparía ~145 px, por encima del `minWidth`.
export const compactDate = (iso) => {
  const [y, m, d] = String(iso || "").split("-");
  return y && m && d ? `${d}-${m}-${y.slice(2)}` : iso || "?";
};

// La confirmación de pagar un resumen dice lo que falta pagar: lo abonado ya se
// pagó. La usan la quincena y el detalle de un resumen. Con `fortnightName`
// agrega dónde está, porque pagarlo no marca pagada a su quincena.
export function payPaymentMessage(name, payment, fortnightName = "") {
  const { pending, paid, total } = paymentSplit(payment);
  const head =
    paid > 0
      ? `Marcar el resumen "${name}" como pagado. De ${fmtCurrency(total)} ya se abonaron ${fmtCurrency(paid)}: falta pagar ${fmtCurrency(pending)}.`
      : `Marcar el resumen "${name}" (${fmtCurrency(total)}) como pagado.`;
  return fortnightName
    ? `${head} Está en la quincena "${fortnightName}", que sigue pendiente hasta que la marques pagada.`
    : head;
}

// Ordena quincenas por período (periodFrom, la más reciente primero), no por
// fecha de creación: una quincena armada tarde queda en su lugar cronológico.
// Las que no tienen período van después de las que sí; con el mismo
// periodFrom, o sin período las dos, decide createdAt (la más nueva primero).
export function compareFortnightPeriod(a, b) {
  if (a.periodFrom && b.periodFrom && a.periodFrom !== b.periodFrom) {
    return a.periodFrom < b.periodFrom ? 1 : -1; // desc: más reciente primero
  }
  if (!!a.periodFrom !== !!b.periodFrom) return a.periodFrom ? -1 : 1;
  return millisOf(b.createdAt) - millisOf(a.createdAt);
}
