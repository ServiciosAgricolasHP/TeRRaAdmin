// El informe de deudas de una contraparte como documento, con los mismos
// bloques que el informe general (`reportDocument`): el resumen, el balance de
// cada deuda, lo pendiente con sus abonos, la historia del período (lo pagado y
// lo anulado) y sus pagos y abonos por fecha. Los adjuntos de cada documento
// van en `files`, en el orden del informe y con de dónde viene cada uno
// (`context`), para abrirlos en el visor.
import { kindMeta, debtState, remainingOf, partialPaidOf, extraOf, paidTotalOf, paidLabel, isCheque } from "../../../utils/commitments";
import { closedOn, finalPaymentOf } from "../../../utils/counterpartyReport";
import { fmtCurrency } from "../../../utils/format";
import {
  fmtDate,
  STATE_NOTE,
  STATE_TONE,
  itemDetail,
  itemVat,
  reportSubtitle,
  counterpartyTitle,
  balanceTable,
  payoffNote,
  debtLabel,
  laterDetail,
} from "./reportDocument";

// "1 pago", "3 documentos".
const countLabel = (n, noun) => `${n} ${noun}${n === 1 ? "" : "s"}`;

// "21-12-2025 a hoy", o "inicio a hoy" sin período.
export const historyRange = (from, to) => `${fmtDate(from) || "inicio"} a ${fmtDate(to) || "hoy"}`;

export const counterpartyReportTitle = (report) => `Informe de deudas: ${counterpartyTitle(report)}`;

export const counterpartySubtitle = (report, { today, companyName }) =>
  `${reportSubtitle(report, { today, companyName })} · historial ${historyRange(report.from, report.to)}`;

// "Deuda personal, cuota 2/3" o "Cheque emitido, N° 1234".
export const docLabel = (c) =>
  [kindMeta(c.kind).label, c.installment?.of ? `cuota ${c.installment.n}/${c.installment.of}` : "", c.chequeNumber ? `N° ${c.chequeNumber}` : ""]
    .filter(Boolean)
    .join(", ");

// Una deuda de una sola contraparte se nombra por lo que es: el crédito, la
// deuda en cuotas o el tipo de sus documentos sueltos.
export const partyDebtTitle = (d) => debtLabel(d) || (d.kind ? kindMeta(d.kind).label : "Pagos sueltos");

// Los abonos de un documento, por fecha. `group` dice si fue un abono a toda la
// deuda, repartido entre sus cuotas.
export const abonosOf = (c) =>
  [...(c.partialPayments || [])]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((p) => ({ date: p.date || "", amount: Number(p.amount) || 0, notes: p.notes || "", group: !!p.groupId }));

export const abonoLabel = (a) => (a.group ? "Abono a toda la deuda" : "Abono");

// Cómo se cerró un documento de la historia: pagado (o cobrado, un cheque) o
// anulado.
export const closedLabel = (c) => (c.status === "paid" ? paidLabel(c.kind) : "Anulado");

// El pago que cerró un documento con abonos: lo que faltaba al marcarlo
// pagado.
export const finalPaymentLabel = (c) => (isCheque(c.kind) ? "Cobro del saldo" : "Pago del saldo");

// Un pago que cerró un documento con abonos es el pago del saldo.
export function movementLabel(m) {
  const [first] = m.docs;
  if (m.type === "payment" && first.partialPayments?.length) return finalPaymentLabel(first);
  if (m.type === "payment") return isCheque(first.kind) ? "Cheque cobrado" : "Pago";
  return m.type === "groupPartial" ? "Abono a toda la deuda" : "Abono";
}

// El documento de un pago o abono, con su concepto. Un abono a toda la deuda
// nombra las cuotas entre las que se repartió.
export function movementDoc(m) {
  const [first] = m.docs;
  const parts = m.docs.map((c) => (c.installment?.of ? `${c.installment.n}/${c.installment.of}` : fmtDate(c.dueDate)));
  const label = m.docs.length === 1 ? docLabel(first) : `${kindMeta(first.kind).label}, repartido en las cuotas ${parts.join(", ")}`;
  return [label, first.concept].filter(Boolean).join(" · ");
}

const PENDING_COLUMNS = [
  { label: "Vence", width: 20 },
  { label: "Tipo", width: 26 },
  { label: "Detalle" },
  { label: "Monto", num: true, width: 22 },
  { label: "Abonado", num: true, width: 22 },
  { label: "Falta", num: true, width: 22 },
  { label: "IVA", num: true, width: 18 },
];

const HISTORY_COLUMNS = [
  { label: "Fecha", width: 22 },
  { label: "Vencía", width: 20 },
  { label: "Tipo", width: 30 },
  { label: "Detalle" },
  { label: "Monto", num: true, width: 24 },
  { label: "Pagado", num: true, width: 24 },
];

const MOVEMENT_COLUMNS = [
  { label: "Fecha", width: 22 },
  { label: "Movimiento", width: 40 },
  { label: "Documento" },
  { label: "Monto", num: true, width: 28 },
];

export function counterpartyDocument(report, { today, companyName }) {
  const { totals, debts, pending, detail, history, movements, sums, payoffDate } = report;
  const blocks = [];
  const files = [];
  const h2 = (text) => blocks.push({ kind: "h2", text });
  const p = (text, muted = false) => blocks.push({ kind: "p", text, muted });
  const table = (columns, rows) => blocks.push({ kind: "table", columns, rows });
  const totalRow = (cells) => ({ cells, total: true });
  const sumRow = (label, sum, tone) => ({ cells: [label, String(sum.count), fmtCurrency(sum.total)], tone });
  const range = historyRange(report.from, report.to);
  const who = counterpartyTitle(report);

  // El detalle de un documento, con sus notas y sus adjuntos, que se suman a
  // `files`.
  const detailCell = (c) => {
    const context = `${docLabel(c)} · vence ${fmtDate(c.dueDate)}`;
    const named = (c.attachments || []).map((a) => {
      files.push({ ...a, context });
      return { index: files.length - 1, name: a.name };
    });
    return { text: itemDetail(c, { withPartials: false }), sub: c.notes || "", muted: true, files: named };
  };

  h2("Resumen");
  table(
    [{ label: "Concepto" }, { label: "Pagos", num: true, width: 22 }, { label: "Monto", num: true, width: 32 }],
    [
      { ...sumRow("Pendiente por pagar", totals.pending), bold: true },
      ...(totals.postponed.count ? [sumRow("Aplazado (sin fecha)", totals.postponed, "warn")] : []),
      sumRow("Vencido sin pagar", totals.overdue, totals.overdue.count ? "danger" : undefined),
      ...(totals.protested.count ? [sumRow("Cheques protestados", totals.protested, "danger")] : []),
      ...(totals.pending.vat ? [{ cells: [{ text: "IVA incluido en lo pendiente", muted: true }, "", { text: fmtCurrency(totals.pending.vat), muted: true }] }] : []),
      sumRow(`Pagos y abonos del ${range}`, sums.movements),
    ],
  );
  if (pending.length === 0) p(`No hay pagos pendientes con ${who}.`);
  else if (payoffDate) p(`Todo queda pagado el ${fmtDate(payoffDate)}${payoffNote(report) ? ` (${payoffNote(report)})` : ""}.`);
  if (sums.movements.extra) p(`Lo pagado en el período incluye ${fmtCurrency(sums.movements.extra)} de interés.`, true);

  if (debts.length > 0) {
    h2("Balance de deudas");
    blocks.push(balanceTable(report, (d) => ({ text: partyDebtTitle(d), sub: d.concept, bold: true })));
  }

  // Cada pendiente con sus abonos debajo; lo que vence después del corte, en
  // una fila.
  if (pending.length > 0) {
    h2("Pagos pendientes");
    const rows = detail.flatMap((c) => {
      const state = debtState(c, today);
      const vat = itemVat(c);
      return [
        {
          cells: [
            { text: fmtDate(c.dueDate), sub: STATE_NOTE[state] || "", tone: STATE_TONE[state] },
            kindMeta(c.kind).label,
            detailCell(c),
            fmtCurrency(Number(c.amount) || 0),
            partialPaidOf(c) ? fmtCurrency(partialPaidOf(c)) : { text: "—", muted: true },
            { text: fmtCurrency(remainingOf(c)), bold: true },
            { text: vat.vatText, muted: vat.vat === 0 },
          ],
        },
        ...abonosOf(c).map((a) => ({ cells: [fmtDate(a.date), abonoLabel(a), a.notes, "", fmtCurrency(a.amount), "", ""], minor: true })),
      ];
    });
    const later = sums.later;
    if (later.count) {
      rows.push({
        cells: [
          "Más adelante",
          "",
          { text: laterDetail(report), muted: true },
          fmtCurrency(later.amount),
          fmtCurrency(later.partial),
          fmtCurrency(later.remaining),
          fmtCurrency(later.vat),
        ],
      });
    }
    const all = sums.pending;
    rows.push(totalRow(["Total", "", countLabel(all.count, "pago"), fmtCurrency(all.amount), fmtCurrency(all.partial), fmtCurrency(all.remaining), fmtCurrency(all.vat)]));
    table(PENDING_COLUMNS, rows);
  }

  // Lo pagado y lo anulado del período, con sus abonos y el pago del saldo
  // debajo.
  h2(`Historial · ${range}`);
  if (history.length === 0) p("Sin documentos pagados ni anulados en el período.", true);
  else {
    const rows = history.flatMap((c) => {
      const cancelled = c.status === "cancelled";
      const abonos = abonosOf(c);
      const final = finalPaymentOf(c);
      return [
        {
          cells: [
            { text: fmtDate(closedOn(c)), sub: closedLabel(c).toLowerCase(), muted: cancelled },
            fmtDate(c.dueDate),
            kindMeta(c.kind).label,
            detailCell(c),
            { text: fmtCurrency(Number(c.amount) || 0), muted: cancelled },
            cancelled
              ? partialPaidOf(c)
                ? fmtCurrency(partialPaidOf(c))
                : { text: "—", muted: true }
              : { text: fmtCurrency(paidTotalOf(c)), sub: extraOf(c) ? `interés ${fmtCurrency(extraOf(c))}` : "", bold: true },
          ],
        },
        ...abonos.map((a) => ({ cells: [fmtDate(a.date), "", abonoLabel(a), a.notes, "", fmtCurrency(a.amount)], minor: true })),
        ...(abonos.length && final ? [{ cells: [fmtDate(closedOn(c)), "", finalPaymentLabel(c), "", "", fmtCurrency(final)], minor: true }] : []),
      ];
    });
    rows.push(totalRow(["Total", "", "", countLabel(history.length, "documento"), fmtCurrency(sums.history.amount), fmtCurrency(sums.history.paid)]));
    table(HISTORY_COLUMNS, rows);
  }

  h2(`Pagos y abonos · ${range}`);
  if (movements.length === 0) p("Sin pagos ni abonos en el período.", true);
  else
    table(MOVEMENT_COLUMNS, [
      ...movements.map((m) => ({
        cells: [
          fmtDate(m.date),
          { text: movementLabel(m), sub: m.notes },
          { text: movementDoc(m), muted: true },
          { text: fmtCurrency(m.amount), sub: m.extra ? `incluye ${fmtCurrency(m.extra)} de interés` : "" },
        ],
      })),
      totalRow(["Total", countLabel(sums.movements.count, "movimiento"), "", fmtCurrency(sums.movements.total)]),
    ]);

  return { title: counterpartyReportTitle(report), subtitle: counterpartySubtitle(report, { today, companyName }), blocks, files };
}
