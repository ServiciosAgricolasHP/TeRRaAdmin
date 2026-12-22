import { debtState, kindMeta, remainingOf, extraOf, paidTotalOf } from "../../../utils/commitments";
import {
  reportSubtitle,
  debtLabel,
  debtCount,
  fmtDate,
  behindTag,
  debtPayoff,
  behindLabel,
  laterText,
  monthLabel,
  STATE_NOTE,
  itemDetail,
  laterDetail,
  groupLaterDetail,
  counterpartyTitle,
  itemVat,
} from "./reportDocument";
import { reportWorkbook } from "./reportWorkbook";

// Hojas Por mes, Pendientes, Pagados (si se piden) y Balance, en ese orden.
export async function writeReportXlsx(report, { today, companyName, byCounterparty, includePaid, paidFrom, paidTo, fileBase }) {
  const { totals } = report;
  const { sheet, save } = await reportWorkbook(reportSubtitle(report, { today, companyName }));

  sheet(
    "Por mes",
    "Vencimientos por mes",
    [{ label: "Mes", width: 22 }, { label: "Pagos", width: 10 }, { label: "Total del mes", money: true, width: 16 }],
    report.months.map((m) => [m.month === "later" ? laterText(report) : monthLabel(m.month), m.count, m.total]),
  );

  // El IVA de un cheque queda vacío; el de lo que es sin IVA, en 0.
  const pendingRow = (c) => {
    const vat = itemVat(c);
    return [
      fmtDate(c.dueDate),
      STATE_NOTE[debtState(c, today)] || "",
      kindMeta(c.kind).label,
      c.counterparty,
      itemDetail(c),
      vat.net,
      vat.vatText === "—" ? "" : vat.vat,
      remainingOf(c),
    ];
  };
  const sums = (sum) => [sum.net, sum.vat, sum.total];
  // Por contraparte, sus pagos por fecha, lo de después del corte y un
  // subtotal; si no, todo por fecha.
  const pendingRows = byCounterparty
    ? report.byCounterparty.flatMap((g) => [
        ...g.items.map(pendingRow),
        ...(g.later.count ? [["Más adelante", "", "", g.name, groupLaterDetail(report, g), ...sums(g.later)]] : []),
        { values: ["", "", "", `Total ${counterpartyTitle(g)}`, "", ...sums(g.total)], bold: true },
      ])
    : [
        ...report.detail.map(pendingRow),
        ...(totals.later.count ? [["Más adelante", "", "", "", laterDetail(report), ...sums(totals.later)]] : []),
      ];
  sheet(
    "Pendientes",
    byCounterparty ? "Detalle de pagos pendientes por contraparte" : "Detalle de pagos pendientes",
    [
      { label: "Vence", width: 12 },
      { label: "Situación", width: 12 },
      { label: "Tipo", width: 18 },
      { label: "A quién", width: 28 },
      { label: "Detalle", width: 36 },
      { label: "Neto", money: true, width: 16 },
      { label: "IVA", money: true, width: 14 },
      { label: "Monto", money: true, width: 16 },
    ],
    pendingRows,
    ["Total", "", "", "", "", ...sums(totals.pending)],
  );

  if (includePaid) {
    sheet(
      "Pagados",
      `Pagos realizados · ${fmtDate(paidFrom) || "inicio"} a ${fmtDate(paidTo) || "hoy"}`,
      [
        { label: "Pagado el", width: 12 },
        { label: "Vencía", width: 12 },
        { label: "Tipo", width: 18 },
        { label: "A quién", width: 28 },
        { label: "Detalle", width: 36 },
        { label: "Monto original", money: true, width: 16 },
        { label: "Interés / extra", money: true, width: 16 },
        { label: "Total pagado", money: true, width: 16 },
      ],
      report.paid.map((c) => [
        fmtDate(c.paidAt),
        fmtDate(c.dueDate),
        kindMeta(c.kind).label,
        c.counterparty,
        itemDetail(c),
        Number(c.amount) || 0,
        extraOf(c),
        paidTotalOf(c),
      ]),
      ["Total", "", "", "", "", totals.paid.amount, totals.paid.extra, totals.paid.total],
    );
  }

  // El balance de cada deuda va en la última hoja, como en el PDF.
  // Columnas de lo que se debe sin fecha vigente, solo si hay algo.
  const stateKeys = ["postponed", "overdue", "protested"].filter((k) => k === "overdue" || totals[k].count > 0);
  const STATE_HEAD = { overdue: "Vencido", protested: "Protestado", postponed: "Aplazado" };

  sheet(
    "Balance",
    "Balance de deudas",
    [
      { label: "Deuda", width: 30 },
      { label: "Tipo", width: 22 },
      { label: "Pendientes", width: 12 },
      { label: "Saldo", money: true, width: 16 },
      ...stateKeys.map((k) => ({ label: STATE_HEAD[k], money: true })),
      { label: "Próximo pago", width: 14 },
      { label: "Queda pagada", width: 32 },
    ],
    report.debts.map((d) => [
      d.counterparty,
      [debtLabel(d), d.concept].filter(Boolean).join(" · "),
      debtCount(d),
      d.pending.total,
      ...stateKeys.map((k) => d[k].total),
      fmtDate(d.nextDue),
      behindTag(d) ? `${debtPayoff(d)} (${behindTag(d)})` : debtPayoff(d),
    ]),
    [
      "Total",
      "",
      totals.pending.count,
      totals.pending.total,
      ...stateKeys.map((k) => totals[k].total),
      "",
      [report.payoffDate ? fmtDate(report.payoffDate) : "", totals.behind.count ? `(${behindLabel(totals.behind.count, "pago")})` : ""]
        .filter(Boolean)
        .join(" "),
    ],
  );

  await save(fileBase);
}
