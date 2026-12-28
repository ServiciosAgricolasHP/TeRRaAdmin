import { describe, it, expect } from "vitest";
import { blockingOf, carrierPayrollChecks } from "./carrierPayrollChecks";

const BANK = { holderRut: "76987650-3", holderName: "Ríos", bankCode: "037", accountType: 0, accountNumber: "61234509" };

const row = (carrierId, alias, extra = {}) => ({
  carrierId,
  alias,
  method: "bank",
  bank: BANK,
  debt: 100_000,
  amount: 100_000,
  summaries: [{ id: "p1" }],
  ...extra,
});

const found = (rows, rest = {}) => carrierPayrollChecks({ rows, ...rest });
const idsOf = (checks) => checks.map((c) => c.id);

describe("carrierPayrollChecks", () => {
  it("sin nada raro no encuentra nada", () => {
    expect(found([row("c1", "Ríos")])).toEqual([]);
  });

  it("marca en rojo una fila de transferencia sin cuenta", () => {
    const checks = found([row("c1", "Ríos", { bank: null })]);
    expect(idsOf(checks)).toEqual(["missingAccount"]);
    expect(blockingOf(checks)).toHaveLength(1);
  });

  it("no la marca si a esa fila se le paga con cheque", () => {
    expect(found([row("c1", "Ríos", { bank: null, method: "cheque" })])).toEqual([]);
  });

  it("marca en rojo un monto mayor a la deuda", () => {
    const checks = found([row("c1", "Ríos", { amount: 150_000 })]);
    expect(idsOf(checks)).toEqual(["overPaid"]);
    expect(checks[0].items[0].detail).toContain("$150.000");
  });

  it("marca en rojo una fila sin ningún resumen tildado", () => {
    const summaries = [{ id: "p1", pending: 100_000, picked: false }];
    const checks = found([row("c1", "Ríos", { summaries, payable: 0, amount: 0 })]);
    expect(idsOf(checks)).toEqual(["noPicked"]);
    expect(blockingOf(checks)).toHaveLength(1);
  });

  it("avisa cuando la fila deja fuera un resumen más antiguo que los que paga", () => {
    const summaries = [
      { id: "viejo", pending: 80_000, picked: false },
      { id: "nuevo", pending: 100_000, picked: true },
    ];
    const checks = found([row("c1", "Ríos", { summaries, payable: 100_000 })]);
    expect(idsOf(checks)).toEqual(["skipsOlder"]);
    expect(checks[0].items[0].detail).toContain("$80.000");
  });

  it("no avisa si lo que deja fuera es más nuevo que lo que paga", () => {
    const summaries = [
      { id: "viejo", pending: 100_000, picked: true },
      { id: "nuevo", pending: 80_000, picked: false },
    ];
    expect(found([row("c1", "Ríos", { summaries, payable: 100_000 })])).toEqual([]);
  });

  it("avisa cuando la cuenta cambió desde la última nómina que le transfirió", () => {
    const payrolls = [
      { name: "Nómina de Diciembre", items: [{ carrierId: "c1", method: "cheque" }] },
      { name: "Nómina de Noviembre", items: [{ carrierId: "c1", method: "bank", bank: { ...BANK, accountNumber: "999" } }] },
    ];
    const checks = found([row("c1", "Ríos")], { payrolls });
    expect(idsOf(checks)).toEqual(["accountChanged"]);
    expect(checks[0].items[0].detail).toContain("Nómina de Noviembre");
  });

  it("no avisa si la cuenta es la misma", () => {
    const payrolls = [{ name: "Anterior", items: [{ carrierId: "c1", method: "bank", bank: BANK }] }];
    expect(found([row("c1", "Ríos")], { payrolls })).toEqual([]);
  });

  it("avisa cuando dos transportistas cobran en la misma cuenta", () => {
    const checks = found([row("c1", "Ríos"), row("c2", "Furgón")]);
    expect(idsOf(checks)).toEqual(["sharedAccount"]);
    expect(checks[0].items[0].alias).toBe("Ríos, Furgón");
  });

  it("avisa por las vueltas sin precio de los resúmenes que paga", () => {
    const payments = [{ id: "p1", tripIds: ["t1", "t2"] }];
    const trips = [
      { id: "t1", rate: 0, status: "pending" },
      { id: "t2", rate: 25000, status: "pending" },
    ];
    const checks = found([row("c1", "Ríos")], { payments, trips });
    expect(idsOf(checks)).toEqual(["unpricedTrips"]);
    expect(checks[0].items[0].detail).toContain("1 vuelta");
  });

  it("no mira las vueltas sin precio de resúmenes que la nómina no paga", () => {
    const payments = [{ id: "otro", tripIds: ["t1"] }];
    const trips = [{ id: "t1", rate: 0, status: "pending" }];
    expect(found([row("c1", "Ríos")], { payments, trips })).toEqual([]);
  });

  it("los rojos van primero y son los que impiden guardar", () => {
    const checks = found([row("c1", "Ríos", { bank: null }), row("c2", "Furgón", { amount: 500_000 })]);
    expect(idsOf(checks)).toEqual(["missingAccount", "overPaid"]);
    expect(blockingOf(checks)).toHaveLength(2);
  });

  it("sin datos no se cae", () => {
    expect(carrierPayrollChecks()).toEqual([]);
  });
});
