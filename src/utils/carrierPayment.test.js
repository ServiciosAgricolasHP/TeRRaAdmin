import { describe, it, expect } from "vitest";
import {
  applyCarrierPayment,
  splitPayment,
  carrierDebtOf,
  carrierPayrollProgress,
  compareOldestFirst,
  openSummariesOf,
} from "./carrierPayment";

// Un resumen como lo entrega la copia del navegador: `createdAt` queda como
// `{ seconds, nanoseconds }` al pasar por IndexedDB.
const summary = (id, total, { from = "", to = "", status = "pending", abonos, seconds = 0 } = {}) => ({
  id,
  total,
  status,
  abonos,
  periodFrom: from || null,
  periodTo: to || null,
  createdAt: { seconds, nanoseconds: 0 },
});

describe("compareOldestFirst", () => {
  it("ordena por el comienzo del período, del más antiguo al más nuevo", () => {
    const list = [summary("b", 10, { from: "2026-11-16" }), summary("a", 10, { from: "2026-11-01" })];
    expect(list.sort(compareOldestFirst).map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("deja al final los resúmenes sin período", () => {
    const list = [summary("sin", 10), summary("con", 10, { from: "2026-11-01" })];
    expect(list.sort(compareOldestFirst).map((p) => p.id)).toEqual(["con", "sin"]);
  });

  it("con el mismo comienzo desempata por el fin del período", () => {
    const list = [
      summary("largo", 10, { from: "2026-11-01", to: "2026-11-30" }),
      summary("corto", 10, { from: "2026-11-01", to: "2026-11-15" }),
    ];
    expect(list.sort(compareOldestFirst).map((p) => p.id)).toEqual(["corto", "largo"]);
  });

  it("con el mismo período desempata por cuándo se creó", () => {
    const list = [
      summary("nuevo", 10, { from: "2026-11-01", to: "2026-11-15", seconds: 200 }),
      summary("viejo", 10, { from: "2026-11-01", to: "2026-11-15", seconds: 100 }),
    ];
    expect(list.sort(compareOldestFirst).map((p) => p.id)).toEqual(["viejo", "nuevo"]);
  });
});

describe("openSummariesOf", () => {
  it("deja fuera los resúmenes pagados", () => {
    const list = [
      summary("pagado", 10, { from: "2026-11-01", status: "paid" }),
      summary("abierto", 10, { from: "2026-11-16" }),
    ];
    expect(openSummariesOf(list).map((p) => p.id)).toEqual(["abierto"]);
  });

  it("sin resúmenes no se cae", () => {
    expect(openSummariesOf()).toEqual([]);
  });
});

describe("carrierDebtOf", () => {
  it("suma lo que falta de los resúmenes abiertos, con sus abonos descontados", () => {
    const list = [
      summary("a", 2_000_000, { from: "2026-11-01" }),
      summary("b", 3_000_000, { from: "2026-11-16", abonos: [{ amount: 500_000 }] }),
      summary("c", 900_000, { from: "2026-10-01", status: "paid" }),
    ];
    expect(carrierDebtOf(list)).toBe(4_500_000);
  });
});

describe("applyCarrierPayment", () => {
  const dos = summary("dos", 2_000_000, { from: "2026-11-01" });
  const tres = summary("tres", 3_000_000, { from: "2026-11-16" });

  it("cierra los resúmenes que alcanza a cubrir y abona en el primero que no", () => {
    expect(applyCarrierPayment(4_000_000, [tres, dos])).toEqual({
      applications: [
        { paymentId: "dos", amount: 2_000_000, kind: "settle" },
        { paymentId: "tres", amount: 2_000_000, kind: "abono" },
      ],
      leftover: 0,
    });
  });

  it("un pago que no cubre ni el más antiguo entra entero como abono a ese", () => {
    expect(applyCarrierPayment(1_200_000, [tres, dos])).toEqual({
      applications: [{ paymentId: "dos", amount: 1_200_000, kind: "abono" }],
      leftover: 0,
    });
  });

  it("el pago de toda la deuda cierra todos los resúmenes", () => {
    const { applications, leftover } = applyCarrierPayment(5_000_000, [tres, dos]);
    expect(applications.map((a) => a.kind)).toEqual(["settle", "settle"]);
    expect(leftover).toBe(0);
  });

  it("descuenta los abonos que el resumen ya tenía", () => {
    const conAbono = summary("dos", 2_000_000, { from: "2026-11-01", abonos: [{ amount: 1_500_000 }] });
    expect(applyCarrierPayment(500_000, [conAbono])).toEqual({
      applications: [{ paymentId: "dos", amount: 500_000, kind: "settle" }],
      leftover: 0,
    });
  });

  it("un resumen ya abonado entero no recibe nada y no se cierra", () => {
    const cubierto = summary("cubierto", 1_000_000, { from: "2026-11-01", abonos: [{ amount: 1_000_000 }] });
    expect(applyCarrierPayment(600_000, [cubierto, tres])).toEqual({
      applications: [{ paymentId: "tres", amount: 600_000, kind: "abono" }],
      leftover: 0,
    });
  });

  it("lo que sobra de un pago mayor a la deuda queda a la vista", () => {
    expect(applyCarrierPayment(6_000_000, [dos])).toEqual({
      applications: [{ paymentId: "dos", amount: 2_000_000, kind: "settle" }],
      leftover: 4_000_000,
    });
  });

  it("un pago en cero, negativo o sin resúmenes no reparte nada", () => {
    expect(applyCarrierPayment(0, [dos]).applications).toEqual([]);
    expect(applyCarrierPayment(-5000, [dos]).applications).toEqual([]);
    expect(applyCarrierPayment(1000).applications).toEqual([]);
  });

  it("redondea al peso el monto que reparte", () => {
    const chico = summary("chico", 10_000, { from: "2026-11-01" });
    expect(applyCarrierPayment(2500.4, [chico])).toEqual({
      applications: [{ paymentId: "chico", amount: 2500, kind: "abono" }],
      leftover: 0,
    });
  });
});

describe("splitPayment", () => {
  it("reparte sobre una lista de pendientes, del primero al último", () => {
    const { applications, leftover } = splitPayment(250_000, [
      { id: "a", pending: 200_000 },
      { id: "b", pending: 300_000 },
    ]);
    expect(applications).toEqual([
      { paymentId: "a", amount: 200_000, kind: "settle" },
      { paymentId: "b", amount: 50_000, kind: "abono" },
    ]);
    expect(leftover).toBe(0);
  });

  it("lo que sobra queda en leftover y nada se reparte de más", () => {
    const { applications, leftover } = splitPayment(300_000, [{ id: "a", pending: 100_000 }]);
    expect(applications).toEqual([{ paymentId: "a", amount: 100_000, kind: "settle" }]);
    expect(leftover).toBe(200_000);
  });

  it("sin monto ni lista no reparte nada", () => {
    expect(splitPayment(0, [{ id: "a", pending: 100 }])).toEqual({ applications: [], leftover: 0 });
    expect(splitPayment(100)).toEqual({ applications: [], leftover: 100 });
  });
});

describe("carrierPayrollProgress", () => {
  const row = (carrierId, method, amount, paidAt = null) => ({ carrierId, method, amount, paidAt });

  it("sin filas pagadas, la nómina está entera pendiente", () => {
    const p = carrierPayrollProgress([row("a", "bank", 100_000), row("b", "cheque", 50_000)]);
    expect(p).toMatchObject({ paidCount: 0, paidTotal: 0, pendingCount: 2, pendingTotal: 150_000, allPaid: false, bankPaid: false });
    expect(p.bankPending.map((it) => it.carrierId)).toEqual(["a"]);
    expect(p.chequePending.map((it) => it.carrierId)).toEqual(["b"]);
  });

  it("con las transferencias pagadas y un cheque sin entregar, la nómina sigue pendiente", () => {
    const p = carrierPayrollProgress([
      row("a", "bank", 100_000, "2026-12-26T12:00:00.000Z"),
      row("b", "cheque", 50_000),
    ]);
    expect(p).toMatchObject({ paidCount: 1, paidTotal: 100_000, pendingCount: 1, pendingTotal: 50_000, allPaid: false, bankPaid: true });
    expect(p.bankPending).toEqual([]);
    expect(p.chequePending).toHaveLength(1);
  });

  it("con todas las filas pagadas, la nómina está pagada", () => {
    const p = carrierPayrollProgress([
      row("a", "bank", 100_000, "2026-12-26T12:00:00.000Z"),
      row("b", "cheque", 50_000, "2026-12-27T12:00:00.000Z"),
    ]);
    expect(p).toMatchObject({ paidCount: 2, pendingCount: 0, pendingTotal: 0, allPaid: true, bankPaid: true });
  });

  it("una nómina de puros cheques no tiene transferencias que pagar", () => {
    const p = carrierPayrollProgress([row("b", "cheque", 50_000)]);
    expect(p.bankPaid).toBe(false);
    expect(p.bankPending).toEqual([]);
  });

  it("sin filas no hay nada pagado ni pendiente", () => {
    expect(carrierPayrollProgress()).toMatchObject({ paidCount: 0, pendingCount: 0, allPaid: false, bankPaid: false });
  });
});
