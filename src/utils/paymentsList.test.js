import { describe, expect, it } from "vitest";
import { recentPayments } from "./paymentsList";

const day = (iso) => ({ seconds: Date.parse(`${iso}T12:00:00Z`) / 1000, nanoseconds: 0 });
const since = Date.parse("2026-09-01T00:00:00Z");
const ids = (list) => list.map((p) => p.id);

describe("recentPayments", () => {
  it("trae los pendientes aunque se hayan creado antes del corte", () => {
    const payments = [
      { id: "viejo", status: "pending", createdAt: day("2026-03-10") },
      { id: "nuevo", status: "pending", createdAt: day("2026-10-10") },
      { id: "sinFecha", status: "pending" },
    ];
    expect(ids(recentPayments(payments, since))).toEqual(["viejo", "nuevo", "sinFecha"]);
  });

  it("de los pagados, solo los pagados desde el corte", () => {
    const payments = [
      { id: "pagadoAntes", status: "paid", createdAt: day("2026-03-10"), paidAt: day("2026-04-01") },
      { id: "pagadoDespues", status: "paid", createdAt: day("2026-03-10"), paidAt: day("2026-10-01") },
    ];
    expect(ids(recentPayments(payments, since))).toEqual(["pagadoDespues"]);
  });

  it("un pagado sin `paidAt` cuenta por su creación, y sin ninguna de las dos queda fuera", () => {
    const payments = [
      { id: "creadoAntes", status: "paid", createdAt: day("2026-03-10") },
      { id: "creadoDespues", status: "paid", createdAt: day("2026-10-10") },
      { id: "sinMarcas", status: "paid" },
    ];
    expect(ids(recentPayments(payments, since))).toEqual(["creadoDespues"]);
  });

  it("acepta una lista vacía o que falta", () => {
    expect(recentPayments(null, since)).toEqual([]);
    expect(recentPayments([], since)).toEqual([]);
  });
});
