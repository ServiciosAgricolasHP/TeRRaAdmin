import { describe, it, expect } from "vitest";
import { counterpartyKey } from "./commitments";
import { counterpartyChoices, buildCounterpartyReport, paymentMovements, finalPaymentOf, closedOn } from "./counterpartyReport";

const today = "2026-12-21";

// Una deuda personal en 3 cuotas con Ferretería Sur: la primera pagada con
// interés, la segunda con un abono propio y un abono a toda la deuda repartido
// entre la segunda y la tercera.
const debt = [
  {
    id: "q1",
    kind: "personalDebt",
    seriesId: "s1",
    installment: { n: 1, of: 3 },
    status: "paid",
    dueDate: "2026-10-10",
    paidAt: "2026-10-12",
    amount: 100,
    extra: 5,
    counterparty: "Ferretería Sur",
  },
  {
    id: "q2",
    kind: "personalDebt",
    seriesId: "s1",
    installment: { n: 2, of: 3 },
    status: "pending",
    dueDate: "2026-11-10",
    amount: 100,
    counterparty: "FERRETERIA SUR",
    partialPayments: [
      { id: "a1", date: "2026-11-05", amount: 20, notes: "Transferencia" },
      { id: "a2", date: "2026-12-01", amount: 50, groupId: "g1", groupTotal: 60 },
    ],
  },
  {
    id: "q3",
    kind: "personalDebt",
    seriesId: "s1",
    installment: { n: 3, of: 3 },
    status: "pending",
    dueDate: "2027-01-10",
    amount: 100,
    counterparty: "Ferretería Sur",
    partialPayments: [{ id: "a3", date: "2026-12-01", amount: 10, groupId: "g1", groupTotal: 60 }],
  },
];

const others = [
  // Un pago que cerraron sus abonos: no tiene un pago aparte al marcarlo pagado.
  {
    id: "p1",
    kind: "payment",
    status: "paid",
    closedByPartials: true,
    dueDate: "2026-06-01",
    paidAt: "2026-06-20",
    amount: 80,
    counterparty: "Ferretería Sur.",
    partialPayments: [
      { id: "b1", date: "2026-06-10", amount: 30 },
      { id: "b2", date: "2026-06-20", amount: 50 },
    ],
  },
  { id: "nul", kind: "payment", status: "cancelled", dueDate: "2026-08-01", amount: 999, counterparty: "Ferretería Sur" },
  { id: "old", kind: "chequeIssued", status: "paid", dueDate: "2024-03-01", paidAt: "2024-03-02", amount: 70, counterparty: "Ferretería Sur" },
  { id: "rec", kind: "chequeReceived", status: "pending", dueDate: "2026-12-30", amount: 500, counterparty: "Ferretería Sur" },
  { id: "bx", kind: "payment", status: "pending", dueDate: "2026-12-28", amount: 40, counterparty: "Arriendo Centro" },
  { id: "done", kind: "payment", status: "paid", dueDate: "2026-05-01", paidAt: "2026-05-01", amount: 10, counterparty: "Agua Potable" },
];

const items = [...debt, ...others];
const key = counterpartyKey("Ferretería Sur");

describe("contrapartes del informe", () => {
  it("junta las variantes de un nombre, sin lo que se cobra, con lo que falta pagarle", () => {
    const choices = counterpartyChoices(items);
    const ferreteria = choices.find((c) => c.key === key);
    expect(ferreteria.name).toBe("Ferretería Sur");
    expect(ferreteria.open).toBe(2);
    expect(ferreteria.pending).toBe(120);
  });

  it("primero las que tienen algo pendiente, cada grupo por nombre", () => {
    expect(counterpartyChoices(items).map((c) => c.name)).toEqual(["Arriendo Centro", "Ferretería Sur", "Agua Potable"]);
  });
});

describe("pagos y abonos", () => {
  it("lo pagado al marcar pagado descuenta los abonos e incluye el interés", () => {
    expect(finalPaymentOf(debt[0])).toBe(105);
    expect(finalPaymentOf(others[0])).toBe(0);
    expect(finalPaymentOf(debt[1])).toBe(0);
    expect(closedOn(others[1])).toBe("2026-08-01");
  });

  it("un abono a toda la deuda va una sola vez, con todas sus cuotas", () => {
    const moves = paymentMovements(debt);
    expect(moves.map((m) => [m.date, m.type, m.amount, m.docs.map((c) => c.id)])).toEqual([
      ["2026-10-12", "payment", 105, ["q1"]],
      ["2026-11-05", "partial", 20, ["q2"]],
      ["2026-12-01", "groupPartial", 60, ["q2", "q3"]],
    ]);
    expect(moves[0].extra).toBe(5);
    expect(moves[1].notes).toBe("Transferencia");
  });
});

describe("informe de una contraparte", () => {
  const report = buildCounterpartyReport(items, { today, key, from: "2026-01-01", to: "" });

  it("solo sus documentos que se pagan, con el nombre más usado", () => {
    expect(report.name).toBe("Ferretería Sur");
    expect(report.pending.map((c) => c.id)).toEqual(["q2", "q3"]);
    expect(report.pending.every((c) => c.counterparty === "Ferretería Sur")).toBe(true);
    expect(report.debts).toHaveLength(1);
  });

  it("lo pendiente descuenta los abonos y suma su IVA", () => {
    expect(report.totals.pending.total).toBe(120);
    expect(report.sums.pending).toMatchObject({ count: 2, amount: 200, partial: 80, remaining: 120 });
    expect(report.sums.pending.vat).toBe(report.totals.pending.vat);
  });

  it("la historia trae lo pagado y lo anulado del período, por el día en que se cerró", () => {
    expect(report.history.map((c) => c.id)).toEqual(["p1", "nul", "q1"]);
    expect(report.sums.history).toEqual({ amount: 180, paid: 185, extra: 5 });
  });

  it("los pagos y abonos del período, por fecha, con su total", () => {
    expect(report.movements.map((m) => m.date)).toEqual(["2026-06-10", "2026-06-20", "2026-10-12", "2026-11-05", "2026-12-01"]);
    expect(report.sums.movements).toEqual({ count: 5, total: 265, extra: 5 });
  });

  it("sin período trae toda la historia, y el período corta también los abonos", () => {
    const all = buildCounterpartyReport(items, { today, key });
    expect(all.history.map((c) => c.id)).toEqual(["old", "p1", "nul", "q1"]);
    const late = buildCounterpartyReport(items, { today, key, from: "2026-11-01", to: "2026-11-30" });
    expect(late.history).toEqual([]);
    expect(late.movements.map((m) => m.id)).toEqual(["p:q2:a1"]);
    expect(late.pending.map((c) => c.id)).toEqual(["q2", "q3"]);
  });

  it("lo que vence después del corte queda fuera del detalle, con sus sumas", () => {
    const cut = buildCounterpartyReport(items, { today, key, dueUntil: "2026-12-31" });
    expect(cut.detail.map((c) => c.id)).toEqual(["q2"]);
    expect(cut.later.map((c) => c.id)).toEqual(["q3"]);
    expect(cut.sums.later).toMatchObject({ count: 1, amount: 100, partial: 10, remaining: 90 });
  });
});
