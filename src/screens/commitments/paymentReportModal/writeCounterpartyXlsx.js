import { debtState, kindMeta, remainingOf, partialPaidOf, extraOf, paidTotalOf } from "../../../utils/commitments";
import { closedOn, finalPaymentOf } from "../../../utils/counterpartyReport";
import { debtCount, fmtDate, behindTag, debtPayoff, behindLabel, STATE_NOTE, itemDetail, itemVat, laterDetail } from "./reportDocument";
import {
  counterpartySubtitle,
  partyDebtTitle,
  abonosOf,
  abonoLabel,
  closedLabel,
  finalPaymentLabel,
  movementLabel,
  movementDoc,
  historyRange,
} from "./counterpartyDocument";
import { reportWorkbook } from "./reportWorkbook";

const filesOf = (c) => (c.attachments || []).map((a) => a.name).join(" · ");

// El informe de una contraparte en Excel, con las mismas tablas que el PDF:
// Balance, Pendientes (con sus abonos debajo), Historial y Pagos y abonos. Los
// abonos y el pago del saldo van en gris, debajo de su documento.
export async function writeCounterpartyXlsx(report, { today, companyName, fileBase }) {
  const { totals, sums } = report;
  const { sheet, save } = await reportWorkbook(counterpartySubtitle(report, { today, companyName }));

  sheet(
    "Balance",
    "Balance de deudas",
    [
      { label: "Deuda", width: 30 },
      { label: "Concepto", width: 26 },
      { label: "Pendientes", width: 12 },
      { label: "Saldo", money: true, width: 16 },
      { label: "Próximo pago", width: 14 },
      { label: "Queda pagada", width: 32 },
    ],
    report.debts.map((d) => [
      partyDebtTitle(d),
      d.concept,
      debtCount(d),
      d.pending.total,
      fmtDate(d.nextDue),
      behindTag(d) ? `${debtPayoff(d)} (${behindTag(d)})` : debtPayoff(d),
    ]),
    [
      "Total",
      "",
      totals.pending.count,
      totals.pending.total,
      "",
      [report.payoffDate ? fmtDate(report.payoffDate) : "", totals.behind.count ? `(${behindLabel(totals.behind.count, "pago")})` : ""]
        .filter(Boolean)
        .join(" "),
    ],
  );

  // El IVA de un cheque queda vacío; el de lo que es sin IVA, en 0.
  const pendingRows = report.detail.flatMap((c) => {
    const vat = itemVat(c);
    return [
      [
        fmtDate(c.dueDate),
        STATE_NOTE[debtState(c, today)] || "",
        kindMeta(c.kind).label,
        itemDetail(c, { withPartials: false }),
        c.notes || "",
        Number(c.amount) || 0,
        partialPaidOf(c),
        remainingOf(c),
        vat.vatText === "—" ? "" : vat.vat,
        filesOf(c),
      ],
      ...abonosOf(c).map((a) => ({ values: [fmtDate(a.date), "", abonoLabel(a), "", a.notes, "", a.amount, "", "", ""], muted: true })),
    ];
  });
  if (sums.later.count) {
    const later = sums.later;
    pendingRows.push(["Más adelante", "", "", laterDetail(report), "", later.amount, later.partial, later.remaining, later.vat, ""]);
  }
  sheet(
    "Pendientes",
    "Pagos pendientes",
    [
      { label: "Vence", width: 12 },
      { label: "Situación", width: 12 },
      { label: "Tipo", width: 20 },
      { label: "Detalle", width: 32 },
      { label: "Notas", width: 28 },
      { label: "Monto", money: true, width: 14 },
      { label: "Abonado", money: true, width: 14 },
      { label: "Falta", money: true, width: 14 },
      { label: "IVA", money: true, width: 12 },
      { label: "Adjuntos", width: 30 },
    ],
    pendingRows,
    ["Total", "", "", "", "", sums.pending.amount, sums.pending.partial, sums.pending.remaining, sums.pending.vat, ""],
  );

  const historyRows = report.history.flatMap((c) => {
    const cancelled = c.status === "cancelled";
    const abonos = abonosOf(c);
    const final = finalPaymentOf(c);
    return [
      [
        fmtDate(closedOn(c)),
        closedLabel(c),
        fmtDate(c.dueDate),
        kindMeta(c.kind).label,
        itemDetail(c, { withPartials: false }),
        c.notes || "",
        Number(c.amount) || 0,
        cancelled ? partialPaidOf(c) : paidTotalOf(c),
        extraOf(c),
        filesOf(c),
      ],
      ...abonos.map((a) => ({ values: [fmtDate(a.date), "", "", abonoLabel(a), "", a.notes, "", a.amount, "", ""], muted: true })),
      ...(abonos.length && final ? [{ values: [fmtDate(closedOn(c)), "", "", finalPaymentLabel(c), "", "", "", final, "", ""], muted: true }] : []),
    ];
  });
  sheet(
    "Historial",
    `Historial · ${historyRange(report.from, report.to)}`,
    [
      { label: "Fecha", width: 12 },
      { label: "Estado", width: 12 },
      { label: "Vencía", width: 12 },
      { label: "Tipo", width: 20 },
      { label: "Detalle", width: 32 },
      { label: "Notas", width: 28 },
      { label: "Monto", money: true, width: 14 },
      { label: "Pagado", money: true, width: 14 },
      { label: "Interés", money: true, width: 12 },
      { label: "Adjuntos", width: 30 },
    ],
    historyRows,
    ["Total", "", "", "", "", "", sums.history.amount, sums.history.paid, sums.history.extra, ""],
  );

  sheet(
    "Pagos y abonos",
    `Pagos y abonos · ${historyRange(report.from, report.to)}`,
    [
      { label: "Fecha", width: 12 },
      { label: "Movimiento", width: 24 },
      { label: "Documento", width: 40 },
      { label: "Notas", width: 28 },
      { label: "Monto", money: true, width: 14 },
      { label: "Interés", money: true, width: 12 },
    ],
    report.movements.map((m) => [fmtDate(m.date), movementLabel(m), movementDoc(m), m.notes, m.amount, m.extra]),
    ["Total", "", "", "", sums.movements.total, sums.movements.extra],
  );

  await save(fileBase);
}
