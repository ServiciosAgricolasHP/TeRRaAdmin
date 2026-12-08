// Las facturas informales (`informalInvoices`): lo que se le cobra a un
// cliente sin un documento del SII. Van aparte de las facturas del RCV, así no
// entran en los libros de compra y venta, en el IVA ni en la Proyección, y se
// cobran desde la pestaña ⏳ Pendientes de Facturación. El monto va siempre sin
// IVA; cada una es de una empresa y de una faena (la subfaena y el ciclo son
// opcionales) y lleva sus abonos, como una factura.
import { counterpartiesOf, subjobCounterparty } from "./jobCounterparties";
import { fmtCurrency } from "./format";
import { pinKeyOf } from "./receivables";
import { formatRutForDisplay, normalizeRut, validateRut } from "./rutUtils";
import { unshout } from "./textCase";
import { matchesSearchQuery, normalizeSearchText } from "./textSearch";

// Los estados que puede tener, en el orden del selector.
export const INFORMAL_STATUSES = ["unpaid", "paid", "cancelled"];

const sumPayments = (payments) => (payments || []).reduce((s, p) => s + (Number(p?.amount) || 0), 0);

// Lo que falta por cobrar: `{ category, amount }`, con la categoría de la
// pestaña Pendientes ("full" sin abonos, "partial" con alguno), o null si ya
// no se debe nada, está pagada o anulada.
export function informalPending(inv) {
  if ((inv?.paymentStatus || "unpaid") !== "unpaid") return null;
  const paid = Number(inv.amountPaid) || 0;
  const pending = (Number(inv.amount) || 0) - paid;
  if (pending <= 0.5) return null;
  return { category: paid > 0 ? "partial" : "full", amount: pending };
}

// El estado que le toca después de cambiar sus abonos o su monto, o null si
// no cambia. Los abonos que cubren el monto la dejan pagada, y una que estaba
// pagada por sus abonos vuelve a "No pagado" si dejan de cubrirlo (se quitó
// un abono o subió el monto). Un "Pagado" marcado a mano, sin abonos que lo
// cubrieran, y una anulada no cambian.
export function informalStatusAfter(inv, { amount = inv?.amount, payments = inv?.payments } = {}) {
  const total = Number(amount) || 0;
  if (total <= 0) return null;
  const current = inv?.paymentStatus || "unpaid";
  const after = sumPayments(payments);
  if (current === "unpaid" && after >= total) return "paid";
  const before = Number(inv?.amountPaid) || 0;
  const paidByPayments = before > 0 && before >= (Number(inv?.amount) || 0);
  if (current === "paid" && paidByPayments && after < total) return "unpaid";
  return null;
}

// El cliente que sugiere una faena: la contraparte de la subfaena o, si la
// faena tiene una sola, esa; sin contraparte, el dueño de la faena como
// nombre. `{ rut, name }`, con el RUT sin puntos.
export function informalClientOf(job, subjob) {
  const list = counterpartiesOf(job);
  const counterparty = (subjob && subjobCounterparty(subjob, job)) || (list.length === 1 ? list[0] : null);
  if (counterparty) return { rut: counterparty.rut, name: counterparty.name };
  return { rut: "", name: String(job?.owner || "").trim() };
}

// Qué le falta al formulario para guardarse, o "" si está listo. El monto no
// puede quedar bajo lo que ya se abonó.
export function informalInvoiceProblem(values, { amountPaid = 0 } = {}) {
  if (!values?.companyId) return "Elige la empresa.";
  if (!values.jobId) return "Elige la faena.";
  const rut = normalizeRut(values.clientRut);
  if (!rut && !String(values.clientName || "").trim()) return "Falta el cliente: su nombre o su RUT.";
  if (rut && !validateRut(rut)) return `El RUT ${formatRutForDisplay(rut)} no es válido.`;
  if (!values.date) return "Falta la fecha.";
  const amount = Math.round(Number(values.amount) || 0);
  if (amount <= 0) return "El monto tiene que ser mayor a 0.";
  if (amount < amountPaid) return `El monto no puede quedar bajo lo abonado (${fmtCurrency(amountPaid)}).`;
  return "";
}

// Los datos del formulario como se guardan: el RUT sin puntos, el nombre del
// cliente tal cual (suele ser una razón social), el monto en pesos enteros y
// el detalle sin mayúsculas gritadas.
export function informalInvoicePayload(values) {
  return {
    companyId: values.companyId,
    jobId: values.jobId,
    subjobId: values.subjobId || null,
    cycleId: values.cycleId || null,
    clientRut: normalizeRut(values.clientRut),
    clientName: String(values.clientName || "").trim(),
    date: values.date,
    amount: Math.round(Number(values.amount) || 0),
    detail: unshout(String(values.detail || "").trim()),
  };
}

// La factura informal de un ciclo, sin contar las anuladas: la más nueva si
// tiene más de una. null si no tiene.
export function cycleInformalInvoice(invoices, cycleId) {
  if (!cycleId) return null;
  const own = (invoices || []).filter((inv) => inv.cycleId === cycleId && inv.paymentStatus !== "cancelled");
  own.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  return own[0] || null;
}

// "Fundo Los Aromos › Cuartel Norte › Ciclo 1": la faena, la subfaena y el
// ciclo que tenga. Del ciclo va solo lo que sigue a la faena y la subfaena en
// su etiqueta. Vacío mientras no estén cargadas las faenas.
export function informalPlaceLabel(inv, { jobsById, subjobsById, cyclesById } = {}) {
  if (!jobsById?.size) return "";
  const parts = [jobsById.get(inv?.jobId)?.name || "Faena eliminada"];
  if (inv?.subjobId) parts.push(subjobsById?.get(inv.subjobId)?.name || "Subfaena eliminada");
  if (inv?.cycleId) {
    const label = String(cyclesById?.get(inv.cycleId)?.label || "");
    parts.push(label ? label.split("/").pop().trim() || label : "Ciclo eliminado");
  }
  return parts.join(" › ");
}

// Busca por cliente, RUT (con o sin puntos), detalle y lo que agregue
// `textOf` (la faena, la empresa).
function matchesSearch(inv, search, textOf) {
  const q = String(search || "").trim();
  if (!q) return true;
  const text = [inv.clientName, inv.clientRut, inv.detail, textOf ? textOf(inv) : ""].join(" ");
  return matchesSearchQuery(text, q) || matchesSearchQuery(text, q.replace(/\./g, ""));
}

// Por fecha y, el mismo día, por monto.
function byDate(a, b) {
  const da = String(a.doc.date || "");
  const db = String(b.doc.date || "");
  if (da !== db) return da.localeCompare(db);
  return (Number(b.doc.amount) || 0) - (Number(a.doc.amount) || 0);
}

// Los clientes de un grupo de filas, por RUT o, sin RUT, por nombre, con lo
// que deben en total y por empresa. Una fila resuelta en la visita o una
// pagada no suma; la resuelta cuenta para el orden, así el cliente no cambia
// de lugar mientras se marcan sus facturas.
function groupByClient(rows) {
  const byKey = new Map();
  for (const r of rows) {
    const rut = normalizeRut(r.doc.clientRut);
    const name = String(r.doc.clientName || "").trim();
    const key = rut || `__${normalizeSearchText(name)}`;
    let g = byKey.get(key);
    if (!g) {
      g = { key, rut, razon: name, total: 0, count: 0, weight: 0, rows: [], byCompany: new Map() };
      byKey.set(key, g);
    }
    if (!g.razon && name) g.razon = name;
    g.rows.push(r);
    g.weight += r.pending;
    if (r.resolved || r.closed) continue;
    g.total += r.pending;
    g.count += 1;
    g.byCompany.set(r.doc.companyId, (g.byCompany.get(r.doc.companyId) || 0) + r.pending);
  }
  return [...byKey.values()]
    .map((g) => ({
      ...g,
      rows: g.rows.sort(byDate),
      byCompany: [...g.byCompany].map(([companyId, amount]) => ({ companyId, amount })).sort((a, b) => b.amount - a.amount),
    }))
    .sort((a, b) => b.weight - a.weight || a.razon.localeCompare(b.razon, "es"));
}

// La sección "🧾 Informales por cobrar" de Pendientes. Cada fila es
// `{ doc, category, pending, resolved, closed }`.
// - `companyId`: una empresa, o vacío para todas.
// - `category`: "full", "partial" o vacío, como los botones de la pestaña; con
//   "iva" la sección queda vacía, porque no llevan IVA.
// - `search`: cliente, RUT, detalle y lo que agregue `textOf(inv)`.
// - `pinned`: las filas que se tocaron en la visita (`useReceivableActions`).
//   Una que ya no se debe sigue en su lugar como resuelta, sin sumar.
// - `showPaid`: suma las pagadas y las anuladas, cerradas (`closed`) y sin
//   sumar, con cualquier botón de categoría menos el del IVA.
// `totals` cuenta lo pendiente con la empresa y la búsqueda, sin la
// categoría; `visibleTotal`, lo que se ve.
export function informalView(invoices, { companyId = "", category = "", search = "", pinned = null, showPaid = false, textOf = null } = {}) {
  const totals = { full: 0, partial: 0, total: 0, count: 0 };
  const rows = [];
  for (const inv of invoices || []) {
    if (companyId && inv.companyId !== companyId) continue;
    if (!matchesSearch(inv, search, textOf)) continue;
    const p = informalPending(inv);
    if (p) {
      totals[p.category] += p.amount;
      totals.total += p.amount;
      totals.count += 1;
      rows.push({ doc: inv, category: p.category, pending: p.amount, resolved: false, closed: false });
      continue;
    }
    const pin = pinned?.get(pinKeyOf(inv.id, "full"));
    if (pin) rows.push({ doc: inv, category: pin.category, pending: pin.pending, resolved: true, closed: false });
    else if (showPaid) rows.push({ doc: inv, category: "closed", pending: 0, resolved: false, closed: true });
  }
  const visible = rows.filter((r) => (r.closed ? category !== "iva" : !category || r.category === category));
  const open = visible.filter((r) => !r.resolved && !r.closed);
  return {
    totals,
    visibleTotal: open.reduce((s, r) => s + r.pending, 0),
    visibleCount: open.length,
    groups: groupByClient(visible),
  };
}

// La sección sin lo resuelto en la visita, para copiar, imprimir o bajar en
// Excel. Las pagadas que se ven con "Ver pagadas" se quedan.
export function informalWithoutResolved(view) {
  const groups = view.groups
    .map((g) => ({ ...g, rows: g.rows.filter((r) => !r.resolved) }))
    .filter((g) => g.rows.length > 0);
  return { ...view, groups };
}
