import { describe, it, expect } from "vitest";
import {
  addableCarriersOf,
  draftRowsOf,
  editedRow,
  openSummariesByCarrier,
  pendingGroupsOf,
  periodOfRows,
  rowsTotals,
  sourceSummariesOf,
} from "./carrierPayrollDraft";

const pay = (id, carrierId, total, { from = "", to = "", status = "pending", abonos, fortnightId = null } = {}) => ({
  id,
  carrierId,
  total,
  status,
  abonos,
  payrollId: fortnightId,
  periodFrom: from || null,
  periodTo: to || null,
  createdAt: { seconds: 0, nanoseconds: 0 },
});

const carrier = (id, alias, { bank = null } = {}) => ({ id, alias, name: `${alias} SpA`, bank });

const NO_ROWS = [];

const CON_CUENTA = { holderRut: "11111111-1", bankCode: "001", accountType: 1, accountNumber: "123456" };

describe("openSummariesByCarrier", () => {
  it("agrupa los resúmenes abiertos por transportista, del más antiguo al más nuevo", () => {
    const list = [
      pay("b", "c1", 100, { from: "2026-11-16" }),
      pay("a", "c1", 100, { from: "2026-11-01" }),
      pay("z", "c2", 100, { from: "2026-11-01" }),
      pay("pagado", "c1", 100, { from: "2026-10-01", status: "paid" }),
    ];
    const m = openSummariesByCarrier(list);
    expect(m.get("c1").map((p) => p.id)).toEqual(["a", "b"]);
    expect(m.get("c2").map((p) => p.id)).toEqual(["z"]);
  });
});

describe("sourceSummariesOf", () => {
  const list = [
    pay("q1", "c1", 100, { from: "2026-11-01", to: "2026-11-15", fortnightId: "f1" }),
    pay("q2", "c1", 100, { from: "2026-11-16", to: "2026-11-30", fortnightId: "f2" }),
    pay("suelto", "c2", 100, { from: "2026-12-01", to: "2026-12-10" }),
    pay("pagado", "c3", 100, { from: "2026-11-01", status: "paid" }),
  ];

  it("por quincena trae solo los resúmenes de las quincenas elegidas", () => {
    const got = sourceSummariesOf(list, { kind: "fortnights", fortnightIds: ["f2"] });
    expect(got.map((p) => p.id)).toEqual(["q2"]);
  });

  it("por rango trae los resúmenes cuyo período lo toca", () => {
    const got = sourceSummariesOf(list, { kind: "range", from: "2026-11-20", to: "2026-12-05" });
    expect(got.map((p) => p.id)).toEqual(["q2", "suelto"]);
  });

  it("un resumen sin período entra en cualquier rango", () => {
    const got = sourceSummariesOf([pay("sin", "c1", 100)], { kind: "range", from: "2020-01-01", to: "2020-01-02" });
    expect(got.map((p) => p.id)).toEqual(["sin"]);
  });

  it("todo lo pendiente trae los abiertos y nunca un resumen pagado", () => {
    const got = sourceSummariesOf(list, { kind: "all" });
    expect(got.map((p) => p.id)).toEqual(["q1", "q2", "suelto"]);
  });

  it("todo lo pendiente deja fuera las quincenas que se sacaron", () => {
    const got = sourceSummariesOf(list, { kind: "all", excludedFortnightIds: ["f1"] });
    expect(got.map((p) => p.id)).toEqual(["q2", "suelto"]);
  });

  it("todo lo pendiente deja fuera los sueltos cuando se sacan", () => {
    const got = sourceSummariesOf(list, { kind: "all", excludeLoose: true });
    expect(got.map((p) => p.id)).toEqual(["q1", "q2"]);
  });
});

describe("pendingGroupsOf", () => {
  it("nombra las quincenas de lo pendiente y dice si hay sueltos", () => {
    const list = [
      pay("q1", "c1", 100, { fortnightId: "f1" }),
      pay("q1b", "c2", 100, { fortnightId: "f1" }),
      pay("q2", "c1", 100, { fortnightId: "f2" }),
      pay("suelto", "c2", 100),
      pay("pagado", "c3", 100, { status: "paid", fortnightId: "f3" }),
    ];
    expect(pendingGroupsOf(list)).toEqual({ fortnightIds: ["f1", "f2"], hasLoose: true });
  });

  it("sin resúmenes sueltos lo dice, y sin datos no se cae", () => {
    expect(pendingGroupsOf([pay("q1", "c1", 100, { fortnightId: "f1" })])).toEqual({
      fortnightIds: ["f1"],
      hasLoose: false,
    });
    expect(pendingGroupsOf()).toEqual({ fortnightIds: [], hasLoose: false });
  });
});

describe("draftRowsOf", () => {
  const carriers = [carrier("c2", "Bravo", { bank: CON_CUENTA }), carrier("c1", "Alfa", { bank: CON_CUENTA })];

  it("propone una fila por transportista del origen, ordenadas por alias", () => {
    const payments = [
      pay("a", "c1", 2_000_000, { from: "2026-11-01", fortnightId: "f1" }),
      pay("b", "c2", 500_000, { from: "2026-11-02", fortnightId: "f1" }),
    ];
    const rows = draftRowsOf({ payments, carriers, source: { kind: "fortnights", fortnightIds: ["f1"] } });
    expect(rows.map((r) => r.alias)).toEqual(["Alfa", "Bravo"]);
    expect(rows[0].amount).toBe(2_000_000);
  });

  it("el monto es toda la deuda, también la de resúmenes fuera del origen", () => {
    const payments = [
      pay("viejo", "c1", 1_000_000, { from: "2026-10-01", fortnightId: "f0" }),
      pay("nuevo", "c1", 2_000_000, { from: "2026-11-01", fortnightId: "f1" }),
    ];
    const [row] = draftRowsOf({ payments, carriers, source: { kind: "fortnights", fortnightIds: ["f1"] } });
    expect(row.debt).toBe(3_000_000);
    expect(row.summaries.map((s) => [s.id, s.inSource])).toEqual([
      ["viejo", false],
      ["nuevo", true],
    ]);
  });

  it("descuenta los abonos y marca el resumen que ya está cubierto", () => {
    const payments = [
      pay("cubierto", "c1", 1_000_000, { from: "2026-10-01", abonos: [{ amount: 1_000_000 }] }),
      pay("abierto", "c1", 800_000, { from: "2026-11-01", abonos: [{ amount: 300_000 }] }),
    ];
    const [row] = draftRowsOf({ payments, carriers, source: { kind: "all" } });
    expect(row.debt).toBe(500_000);
    expect(row.summaries.map((s) => s.settled)).toEqual([true, false]);
  });

  it("deja fuera a quien no debe nada, como los resúmenes en $0 de un propio", () => {
    const payments = [pay("cero", "c1", 0, { from: "2026-11-01" })];
    expect(draftRowsOf({ payments, carriers, source: { kind: "all" } })).toEqual([]);
  });

  it("sin datos bancarios la fila nace en cheque", () => {
    const payments = [pay("a", "c3", 100_000, { from: "2026-11-01" })];
    const [row] = draftRowsOf({ payments, carriers: [carrier("c3", "Charlie")], source: { kind: "all" } });
    expect(row.method).toBe("cheque");
  });

  it("sin origen ni datos no se cae", () => {
    expect(draftRowsOf()).toEqual([]);
  });

  it("uno por uno no trae a nadie: las filas son las que se agregan a mano", () => {
    const payments = [pay("a", "c1", 500_000, { from: "2026-11-01" })];
    expect(draftRowsOf({ payments, carriers, source: { kind: "manual" } })).toEqual([]);
    const rows = draftRowsOf({ payments, carriers, source: { kind: "manual" }, added: ["c1"] });
    expect(rows.map((r) => r.alias)).toEqual(["Alfa"]);
    expect(rows[0].amount).toBe(500_000);
  });

  it("el agregado a mano trae todos sus resúmenes como elegidos y queda marcado", () => {
    const payments = [
      pay("viejo", "c1", 1_000_000, { from: "2026-10-01", fortnightId: "f0" }),
      pay("nuevo", "c1", 2_000_000, { from: "2026-11-01", fortnightId: "f1" }),
    ];
    const [row] = draftRowsOf({ payments, carriers, source: { kind: "manual" }, added: new Set(["c1"]) });
    expect(row.added).toBe(true);
    expect(row.summaries.every((s) => s.inSource)).toBe(true);
  });

  it("el agregado a mano se suma a lo que trae el origen", () => {
    const payments = [
      pay("a", "c1", 500_000, { from: "2026-11-01", fortnightId: "f1" }),
      pay("b", "c2", 300_000, { from: "2026-11-02", fortnightId: "f2" }),
    ];
    const rows = draftRowsOf({
      payments,
      carriers,
      source: { kind: "fortnights", fortnightIds: ["f1"] },
      added: ["c2"],
    });
    expect(rows.map((r) => [r.alias, r.added])).toEqual([
      ["Alfa", false],
      ["Bravo", true],
    ]);
  });

  it("cada resumen dice de qué quincena sale, y queda vacío el que está suelto", () => {
    const payments = [
      pay("enQuincena", "c1", 1_000_000, { from: "2026-10-01", fortnightId: "f1" }),
      pay("suelto", "c1", 500_000, { from: "2026-11-01" }),
    ];
    const fortnights = [{ id: "f1", name: "Quincena de Octubre" }];
    const [row] = draftRowsOf({ payments, carriers, source: { kind: "all" }, fortnights });
    expect(row.summaries.map((s) => [s.fortnightId, s.fortnightName])).toEqual([
      ["f1", "Quincena de Octubre"],
      [null, ""],
    ]);
  });

  it("sin la lista de quincenas el resumen conserva su id y queda sin nombre", () => {
    const payments = [pay("a", "c1", 1_000_000, { from: "2026-10-01", fortnightId: "f1" })];
    const [row] = draftRowsOf({ payments, carriers, source: { kind: "all" } });
    expect(row.summaries[0]).toMatchObject({ fortnightId: "f1", fortnightName: "" });
  });

  it("al que ya trajo el origen, agregarlo no lo marca ni le cambia sus resúmenes", () => {
    const payments = [
      pay("viejo", "c1", 1_000_000, { from: "2026-10-01", fortnightId: "f0" }),
      pay("nuevo", "c1", 2_000_000, { from: "2026-11-01", fortnightId: "f1" }),
    ];
    const [row] = draftRowsOf({
      payments,
      carriers,
      source: { kind: "fortnights", fortnightIds: ["f1"] },
      added: ["c1"],
    });
    expect(row.added).toBe(false);
    expect(row.summaries.map((s) => s.inSource)).toEqual([false, true]);
  });
});

describe("addableCarriersOf", () => {
  const carriers = [
    carrier("c1", "Alfa", { bank: CON_CUENTA }),
    carrier("c2", "Bravo"),
    carrier("c3", "Charlie", { bank: CON_CUENTA }),
  ];
  const payments = [
    pay("a", "c1", 500_000, { from: "2026-11-01" }),
    pay("b", "c2", 900_000, { from: "2026-11-01" }),
    pay("c", "c2", 100_000, { from: "2026-11-16" }),
    pay("pagado", "c3", 700_000, { from: "2026-11-01", status: "paid" }),
  ];

  it("trae a los que deben algo y no están en la nómina, del que más debe al que menos", () => {
    const got = addableCarriersOf({ payments, carriers, rows: NO_ROWS });
    expect(got.map((c) => [c.alias, c.debt])).toEqual([
      ["Bravo", 1_000_000],
      ["Alfa", 500_000],
    ]);
  });

  it("dice en cuántos resúmenes viene la deuda y si tiene cuenta", () => {
    const [bravo] = addableCarriersOf({ payments, carriers, rows: NO_ROWS });
    expect(bravo.summaryCount).toBe(2);
    expect(bravo.hasAccount).toBe(false);
  });

  it("deja fuera a los que ya están en la nómina", () => {
    const got = addableCarriersOf({ payments, carriers, rows: [{ carrierId: "c2" }] });
    expect(got.map((c) => c.alias)).toEqual(["Alfa"]);
  });

  it("deja fuera a quien no debe nada, y sin datos no se cae", () => {
    const got = addableCarriersOf({ payments: [pay("cero", "c1", 0)], carriers, rows: NO_ROWS });
    expect(got).toEqual([]);
    expect(addableCarriersOf()).toEqual([]);
  });
});

describe("editedRow", () => {
  const base = {
    carrierId: "c1",
    alias: "Alfa",
    method: "bank",
    debt: 500_000,
    amount: 500_000,
    summaries: [
      { id: "viejo", pending: 200_000, total: 200_000, paid: 0, settled: false, inSource: true },
      { id: "nuevo", pending: 300_000, total: 300_000, paid: 0, settled: false, inSource: true },
    ],
  };

  it("sin editar paga todos sus resúmenes y toda la deuda", () => {
    const got = editedRow(base);
    expect(got.amount).toBe(500_000);
    expect(got.payable).toBe(500_000);
    expect(got.paymentIds).toEqual([]);
    expect(got.allPicked).toBe(true);
    expect(got.summaries.map((s) => [s.picked, s.applied])).toEqual([
      [true, 200_000],
      [true, 300_000],
    ]);
  });

  it("al sacar un resumen paga solo los que quedan, y los nombra", () => {
    const got = editedRow(base, { excludedPaymentIds: ["viejo"] });
    expect(got.amount).toBe(300_000);
    expect(got.payable).toBe(300_000);
    expect(got.paymentIds).toEqual(["nuevo"]);
    expect(got.allPicked).toBe(false);
    expect(got.summaries.map((s) => [s.picked, s.applied])).toEqual([
      [false, 0],
      [true, 300_000],
    ]);
  });

  it("un monto más bajo se reparte sobre los tildados, del más antiguo al más nuevo", () => {
    const got = editedRow(base, { amount: 250_000 });
    expect(got.summaries.map((s) => s.applied)).toEqual([200_000, 50_000]);
    expect(got.over).toBe(false);
  });

  it("un monto mayor a lo que suman los tildados queda marcado", () => {
    expect(editedRow(base, { excludedPaymentIds: ["nuevo"], amount: 300_000 }).over).toBe(true);
    expect(editedRow(base, { amount: 500_001 }).over).toBe(true);
  });

  it("una fila sin ningún resumen tildado no paga nada y lo dice", () => {
    const got = editedRow(base, { excludedPaymentIds: ["viejo", "nuevo"] });
    expect(got.amount).toBe(0);
    expect(got.payable).toBe(0);
    expect(got.allPicked).toBe(false);
  });

  it("deja pasar la forma de pago y el cheque editados", () => {
    const got = editedRow(base, { method: "cheque", cheque: { chequeNumber: "123" } });
    expect(got.method).toBe("cheque");
    expect(got.cheque).toEqual({ chequeNumber: "123" });
  });

  it("un resumen ya cubierto no recibe plata", () => {
    const row = {
      ...base,
      debt: 300_000,
      summaries: [{ id: "cubierto", pending: 0, settled: true, inSource: true }, base.summaries[1]],
    };
    const got = editedRow(row);
    expect(got.payable).toBe(300_000);
    expect(got.summaries.map((s) => s.applied)).toEqual([0, 300_000]);
  });
});

describe("rowsTotals", () => {
  it("suma el total y lo separa por forma de pago, con a cuántos le va a cada una", () => {
    const rows = [
      { amount: 1_000_000, method: "bank" },
      { amount: 500_000, method: "cheque" },
      { amount: 250_000, method: "bank" },
    ];
    expect(rowsTotals(rows)).toEqual({
      total: 1_750_000,
      bankTotal: 1_250_000,
      chequeTotal: 500_000,
      bankCount: 2,
      chequeCount: 1,
      carrierCount: 3,
    });
  });

  it("un monto escrito a mano se lee como número y nunca resta", () => {
    expect(rowsTotals([{ amount: "150000", method: "bank" }, { amount: -5, method: "bank" }]).total).toBe(150_000);
  });
});

describe("periodOfRows", () => {
  it("va del comienzo más antiguo al fin más nuevo de los resúmenes que paga", () => {
    const rows = [
      { summaries: [{ periodFrom: "2026-11-01", periodTo: "2026-11-15" }] },
      { summaries: [{ periodFrom: "2026-10-20", periodTo: "2026-12-02" }] },
    ];
    expect(periodOfRows(rows)).toEqual({ periodFrom: "2026-10-20", periodTo: "2026-12-02" });
  });

  it("no cuenta los resúmenes que la fila dejó fuera", () => {
    const rows = [
      {
        summaries: [
          { periodFrom: "2026-10-01", periodTo: "2026-10-15", picked: false },
          { periodFrom: "2026-11-01", periodTo: "2026-11-15", picked: true },
        ],
      },
    ];
    expect(periodOfRows(rows)).toEqual({ periodFrom: "2026-11-01", periodTo: "2026-11-15" });
  });

  it("sin fechas queda sin período", () => {
    expect(periodOfRows([{ summaries: [{ periodFrom: null, periodTo: null }] }])).toEqual({
      periodFrom: null,
      periodTo: null,
    });
    expect(periodOfRows()).toEqual({ periodFrom: null, periodTo: null });
  });
});
