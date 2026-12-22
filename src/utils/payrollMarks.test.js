import { describe, it, expect } from "vitest";
import { withoutPayrollMarks } from "./payrollMarks";

describe("withoutPayrollMarks", () => {
  it("quita las marcas de nómina y deja el resto de la jornada", () => {
    const wd = {
      cycleId: "C1",
      laborId: "L1",
      workerRut: "11111111-1",
      date: "2026-12-02",
      qty: 1,
      overtimeHours: 2,
      amount: 22000,
      payrollId: "N1",
      payrollTaggedAt: "t",
      payrollTaggedBy: "u1",
      paidAt: null,
      paidBy: null,
    };
    expect(withoutPayrollMarks(wd)).toEqual({
      cycleId: "C1",
      laborId: "L1",
      workerRut: "11111111-1",
      date: "2026-12-02",
      qty: 1,
      overtimeHours: 2,
      amount: 22000,
    });
  });

  it("no toca el objeto que recibe", () => {
    const wd = { amount: 1000, payrollId: "N1" };
    withoutPayrollMarks(wd);
    expect(wd).toEqual({ amount: 1000, payrollId: "N1" });
  });

  it("deja igual una jornada sin marcas", () => {
    expect(withoutPayrollMarks({ amount: 1000 })).toEqual({ amount: 1000 });
  });
});
