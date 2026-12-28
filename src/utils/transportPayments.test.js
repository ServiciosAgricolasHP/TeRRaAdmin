import { describe, it, expect } from "vitest";
import { paymentSplit } from "./transportPayments";

describe("paymentSplit", () => {
  it("un resumen pagado está cerrado entero", () => {
    expect(paymentSplit({ status: "paid", total: 150000 })).toEqual({ pending: 0, paid: 150000, total: 150000 });
  });

  it("un resumen pendiente sin abonos debe todo", () => {
    expect(paymentSplit({ status: "pending", total: 150000 })).toEqual({ pending: 150000, paid: 0, total: 150000 });
  });

  it("los abonos de un resumen pendiente cuentan como cobrado", () => {
    const p = { status: "pending", total: 150000, abonos: [{ amount: 50000 }, { amount: 20000 }] };
    expect(paymentSplit(p)).toEqual({ pending: 80000, paid: 70000, total: 150000 });
  });

  it("los abonos que pasan el total no dejan deuda negativa ni cobrado de más", () => {
    const p = { status: "pending", total: 100000, abonos: [{ amount: 120000 }] };
    expect(paymentSplit(p)).toEqual({ pending: 0, paid: 100000, total: 100000 });
  });

  it("lee montos escritos como texto y resiste un resumen vacío", () => {
    expect(paymentSplit({ status: "pending", total: "100", abonos: [{ amount: "40" }] })).toEqual({
      pending: 60,
      paid: 40,
      total: 100,
    });
    expect(paymentSplit(undefined)).toEqual({ pending: 0, paid: 0, total: 0 });
  });
});
