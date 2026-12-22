import { describe, it, expect } from "vitest";
import { counterpartyKey } from "../../../utils/commitments";
import { buildCounterpartyReport } from "../../../utils/counterpartyReport";
import { counterpartyDocument, movementDoc, movementLabel, partyDebtTitle } from "./counterpartyDocument";
import { cellLines, cellOf } from "./reportDocument";

const today = "2026-12-21";
const file = (name) => ({ id: name, name, path: `commitments/x/${name}`, contentType: "image/jpeg", size: 1000 });

const items = [
  {
    id: "q1",
    kind: "personalDebt",
    seriesId: "s1",
    installment: { n: 1, of: 2 },
    status: "paid",
    dueDate: "2026-10-10",
    paidAt: "2026-10-12",
    amount: 100,
    counterparty: "Taller Norte",
    partialPayments: [{ id: "a0", date: "2026-10-01", amount: 40 }],
    attachments: [file("transferencia.jpg")],
  },
  {
    id: "q2",
    kind: "personalDebt",
    seriesId: "s1",
    installment: { n: 2, of: 2 },
    status: "pending",
    dueDate: "2027-01-10",
    amount: 100,
    vat: "none",
    counterparty: "Taller Norte",
    notes: "Acordado por teléfono",
    partialPayments: [{ id: "a1", date: "2026-12-01", amount: 30, groupId: "g1" }],
    attachments: [file("acuerdo.pdf"), file("abono.jpg")],
  },
];

const report = buildCounterpartyReport(items, { today, key: counterpartyKey("Taller Norte"), from: "2026-01-01" });
const doc = counterpartyDocument(report, { today, companyName: "" });
const tables = doc.blocks.filter((b) => b.kind === "table");
const textOf = (raw) => String(cellOf(raw).text);

describe("informe de una contraparte como documento", () => {
  it("el título lleva la contraparte y el subtítulo, el período", () => {
    expect(doc.title).toBe("Informe de deudas: Taller Norte");
    expect(doc.subtitle).toContain("historial 01-01-2026 a hoy");
  });

  it("las secciones en orden", () => {
    expect(doc.blocks.filter((b) => b.kind === "h2").map((b) => b.text)).toEqual([
      "Resumen",
      "Balance de deudas",
      "Pagos pendientes",
      "Historial · 01-01-2026 a hoy",
      "Pagos y abonos · 01-01-2026 a hoy",
    ]);
  });

  it("cada abono va debajo de su documento, y el pago del saldo si lo hubo", () => {
    const pending = tables[2].rows;
    expect(pending.map((r) => [textOf(r.cells[1]), !!r.minor])).toEqual([
      ["Deuda personal", false],
      ["Abono a toda la deuda", true],
      ["", false],
    ]);
    const history = tables[3].rows;
    expect(history.filter((r) => r.minor).map((r) => [textOf(r.cells[2]), textOf(r.cells[5])])).toEqual([
      ["Abono", "$40"],
      ["Pago del saldo", "$60"],
    ]);
  });

  it("los adjuntos de cada documento quedan en la lista, con de dónde vienen", () => {
    expect(doc.files.map((f) => [f.name, f.context])).toEqual([
      ["acuerdo.pdf", "Deuda personal, cuota 2/2 · vence 10-01-2027"],
      ["abono.jpg", "Deuda personal, cuota 2/2 · vence 10-01-2027"],
      ["transferencia.jpg", "Deuda personal, cuota 1/2 · vence 10-10-2026"],
    ]);
    const detail = cellOf(tables[2].rows[0].cells[2]);
    expect(detail.files).toEqual([
      { index: 0, name: "acuerdo.pdf" },
      { index: 1, name: "abono.jpg" },
    ]);
    expect(cellLines(detail)).toBe("Cuota 2/2\nAcordado por teléfono\nAdjuntos: acuerdo.pdf · abono.jpg");
  });

  it("un abono a toda la deuda nombra las cuotas entre las que se repartió", () => {
    const docs = [items[0], items[1]];
    expect(movementDoc({ type: "groupPartial", docs })).toBe("Deuda personal, repartido en las cuotas 1/2, 2/2");
    expect(movementDoc({ type: "partial", docs: [{ ...items[1], concept: "Préstamo" }] })).toBe("Deuda personal, cuota 2/2 · Préstamo");
  });

  it("el pago que cierra un documento con abonos es el pago del saldo", () => {
    expect(movementLabel({ type: "payment", docs: [items[0]] })).toBe("Pago del saldo");
    expect(movementLabel({ type: "payment", docs: [{ ...items[0], partialPayments: [] }] })).toBe("Pago");
    expect(movementLabel({ type: "payment", docs: [{ kind: "chequeIssued" }] })).toBe("Cheque cobrado");
    expect(movementLabel({ type: "groupPartial", docs: items })).toBe("Abono a toda la deuda");
  });

  it("una deuda se nombra por lo que es", () => {
    expect(partyDebtTitle(report.debts[0])).toBe("Deuda personal en 2 cuotas");
    expect(partyDebtTitle({ kind: "", installments: null })).toBe("Pagos sueltos");
    expect(partyDebtTitle({ kind: "payment", installments: null })).toBe("Pago comprometido");
  });
});
