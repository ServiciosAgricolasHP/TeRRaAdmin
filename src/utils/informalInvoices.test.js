import { describe, it, expect } from "vitest";
import {
  cycleInformalInvoice,
  informalClientOf,
  informalInvoicePayload,
  informalInvoiceProblem,
  informalPending,
  informalPlaceLabel,
  informalStatusAfter,
  informalView,
  informalWithoutResolved,
} from "./informalInvoices";
import { pinKeyOf } from "./receivables";

// Datos inventados: dos empresas, dos clientes y dos faenas.
const ROBLE = { clientRut: "77111111-4", clientName: "Comercial El Roble SpA" };
const BRISAS = { clientRut: "78222222-8", clientName: "Exportadora Las Brisas SpA" };
const inv = (id, extra = {}) => ({
  id, companyId: "E1", jobId: "F1", subjobId: null, cycleId: null, ...ROBLE,
  date: "2026-10-05", amount: 1000, detail: "Cosecha de octubre", paymentStatus: "unpaid", payments: [], amountPaid: 0, ...extra,
});
const pay = (amount) => ({ id: `p${amount}`, date: "2026-10-10", kind: "abono", amount });

describe("informalPending", () => {
  it("debe el monto entero sin abonos y lo que falta con abonos", () => {
    expect(informalPending(inv("a"))).toEqual({ category: "full", amount: 1000 });
    expect(informalPending(inv("b", { amountPaid: 400 }))).toEqual({ category: "partial", amount: 600 });
  });

  it("no debe nada pagada, anulada o con abonos que cubren el monto", () => {
    expect(informalPending(inv("a", { paymentStatus: "paid" }))).toBeNull();
    expect(informalPending(inv("b", { paymentStatus: "cancelled" }))).toBeNull();
    expect(informalPending(inv("c", { amountPaid: 1000 }))).toBeNull();
  });
});

describe("informalStatusAfter", () => {
  it("queda pagada cuando los abonos cubren el monto", () => {
    expect(informalStatusAfter(inv("a"), { payments: [pay(600), pay(400)] })).toBe("paid");
    expect(informalStatusAfter(inv("a"), { payments: [pay(600)] })).toBeNull();
  });

  it("vuelve a no pagada si estaba pagada por sus abonos y dejan de cubrir el monto", () => {
    const paid = inv("a", { paymentStatus: "paid", payments: [pay(1000)], amountPaid: 1000 });
    expect(informalStatusAfter(paid, { payments: [] })).toBe("unpaid");
    expect(informalStatusAfter(paid, { amount: 1500 })).toBe("unpaid");
    expect(informalStatusAfter(paid, { amount: 800 })).toBeNull();
  });

  it("respeta un pagado a mano y una anulada", () => {
    expect(informalStatusAfter(inv("a", { paymentStatus: "paid" }), { amount: 2000 })).toBeNull();
    expect(informalStatusAfter(inv("a", { paymentStatus: "cancelled" }), { payments: [pay(1000)] })).toBeNull();
  });

  it("al bajar el monto hasta lo abonado, queda pagada", () => {
    const partial = inv("a", { payments: [pay(600)], amountPaid: 600 });
    expect(informalStatusAfter(partial, { amount: 600 })).toBe("paid");
  });
});

describe("informalClientOf", () => {
  const job = { id: "F1", owner: "Juan Pérez", counterparties: [{ rut: "76123456-0", name: "Agrícola Los Robles" }] };

  it("toma la contraparte de la subfaena o la única de la faena", () => {
    const two = { ...job, counterparties: [...job.counterparties, { rut: "77111111-4", name: "Comercial El Roble SpA" }] };
    expect(informalClientOf(two, { counterpartyRut: "77111111-4" })).toEqual({ rut: "77111111-4", name: "Comercial El Roble SpA" });
    expect(informalClientOf(job, null)).toEqual({ rut: "76123456-0", name: "Agrícola Los Robles" });
  });

  it("sin una contraparte que elegir, sugiere el dueño de la faena", () => {
    expect(informalClientOf({ owner: "Juan Pérez" }, null)).toEqual({ rut: "", name: "Juan Pérez" });
    const two = { ...job, counterparties: [...job.counterparties, { rut: "77111111-4", name: "Comercial El Roble SpA" }] };
    expect(informalClientOf(two, null)).toEqual({ rut: "", name: "Juan Pérez" });
  });
});

describe("informalInvoiceProblem", () => {
  const ok = { companyId: "E1", jobId: "F1", clientRut: "", clientName: "Juan Pérez", date: "2026-10-05", amount: "150000" };

  it("pide la empresa, la faena, el cliente, la fecha y un monto", () => {
    expect(informalInvoiceProblem(ok)).toBe("");
    expect(informalInvoiceProblem({ ...ok, companyId: "" })).toBe("Elige la empresa.");
    expect(informalInvoiceProblem({ ...ok, jobId: "" })).toBe("Elige la faena.");
    expect(informalInvoiceProblem({ ...ok, clientName: " " })).toBe("Falta el cliente: su nombre o su RUT.");
    expect(informalInvoiceProblem({ ...ok, clientName: "", clientRut: "76.123.456-0" })).toBe("");
    expect(informalInvoiceProblem({ ...ok, date: "" })).toBe("Falta la fecha.");
    expect(informalInvoiceProblem({ ...ok, amount: "" })).toBe("El monto tiene que ser mayor a 0.");
  });

  it("revisa el RUT y no deja el monto bajo lo abonado", () => {
    expect(informalInvoiceProblem({ ...ok, clientRut: "76123456-1" })).toBe("El RUT 76.123.456-1 no es válido.");
    expect(informalInvoiceProblem({ ...ok, amount: "100000" }, { amountPaid: 120000 })).toBe("El monto no puede quedar bajo lo abonado ($120.000).");
  });
});

describe("informalInvoicePayload", () => {
  it("guarda el RUT sin puntos, el monto entero y el detalle sin gritar", () => {
    expect(informalInvoicePayload({
      companyId: "E1", jobId: "F1", subjobId: "", cycleId: "C1", clientRut: "76.123.456-0", clientName: " Agrícola Los Robles ",
      date: "2026-10-05", amount: "150000.4", detail: "COSECHA DE OCTUBRE",
    })).toEqual({
      companyId: "E1", jobId: "F1", subjobId: null, cycleId: "C1", clientRut: "76123456-0", clientName: "Agrícola Los Robles",
      date: "2026-10-05", amount: 150000, detail: "Cosecha de octubre",
    });
  });
});

describe("cycleInformalInvoice", () => {
  it("devuelve la más nueva del ciclo sin contar las anuladas", () => {
    const list = [
      inv("a", { cycleId: "C1", date: "2026-10-01" }),
      inv("b", { cycleId: "C1", date: "2026-10-09", paymentStatus: "cancelled" }),
      inv("c", { cycleId: "C1", date: "2026-10-05" }),
      inv("d", { cycleId: "C2", date: "2026-10-20" }),
    ];
    expect(cycleInformalInvoice(list, "C1").id).toBe("c");
    expect(cycleInformalInvoice(list, "C3")).toBeNull();
    expect(cycleInformalInvoice(list, "")).toBeNull();
  });
});

describe("informalPlaceLabel", () => {
  const places = {
    jobsById: new Map([["F1", { name: "Fundo Los Aromos" }]]),
    subjobsById: new Map([["S1", { name: "Cuartel Norte" }]]),
    cyclesById: new Map([["C1", { label: "Fundo Los Aromos/Cuartel Norte/Ciclo 1" }]]),
  };

  it("junta la faena, la subfaena y el final de la etiqueta del ciclo", () => {
    expect(informalPlaceLabel(inv("a", { subjobId: "S1", cycleId: "C1" }), places)).toBe("Fundo Los Aromos › Cuartel Norte › Ciclo 1");
    expect(informalPlaceLabel(inv("a"), places)).toBe("Fundo Los Aromos");
    expect(informalPlaceLabel(inv("a", { jobId: "F9" }), places)).toBe("Faena eliminada");
  });

  it("queda vacía mientras no están las faenas", () => {
    expect(informalPlaceLabel(inv("a"), { jobsById: new Map() })).toBe("");
  });
});

describe("informalView", () => {
  const list = [
    inv("a"),
    inv("b", { amountPaid: 400, date: "2026-10-01" }),
    inv("c", { ...BRISAS, companyId: "E2", amount: 5000 }),
    inv("p", { paymentStatus: "paid", amountPaid: 1000 }),
    inv("x", { paymentStatus: "cancelled" }),
  ];

  it("agrupa lo pendiente por cliente, el que más debe primero, con los totales por categoría", () => {
    const view = informalView(list);
    expect(view.groups.map((g) => [g.razon, g.total, g.count])).toEqual([
      ["Exportadora Las Brisas SpA", 5000, 1],
      ["Comercial El Roble SpA", 1600, 2],
    ]);
    expect(view.groups[1].rows.map((r) => [r.doc.id, r.category, r.pending])).toEqual([["b", "partial", 600], ["a", "full", 1000]]);
    expect(view.totals).toEqual({ full: 6000, partial: 600, total: 6600, count: 3 });
    expect([view.visibleTotal, view.visibleCount]).toEqual([6600, 3]);
  });

  it("filtra por empresa, categoría y búsqueda", () => {
    expect(informalView(list, { companyId: "E2" }).groups.map((g) => g.razon)).toEqual(["Exportadora Las Brisas SpA"]);
    expect(informalView(list, { category: "partial" }).groups.flatMap((g) => g.rows.map((r) => r.doc.id))).toEqual(["b"]);
    expect(informalView(list, { category: "iva" }).groups).toEqual([]);
    expect(informalView(list, { search: "78.222.222" }).groups.map((g) => g.razon)).toEqual(["Exportadora Las Brisas SpA"]);
    const byPlace = informalView(list, { search: "aromos", textOf: (i) => (i.id === "a" ? "Fundo Los Aromos" : "") });
    expect(byPlace.groups.flatMap((g) => g.rows.map((r) => r.doc.id))).toEqual(["a"]);
  });

  it("con Ver pagadas suma las pagadas y las anuladas, sin sumar su monto", () => {
    const view = informalView(list, { showPaid: true });
    const roble = view.groups.find((g) => g.razon === "Comercial El Roble SpA");
    expect(roble.rows.map((r) => [r.doc.id, r.closed])).toEqual([["b", false], ["a", false], ["p", true], ["x", true]]);
    expect([roble.total, roble.count]).toEqual([1600, 2]);
    expect(informalView(list, { showPaid: true, category: "full" }).groups.flatMap((g) => g.rows.map((r) => r.doc.id))).toEqual(["c", "a", "p", "x"]);
    expect(informalView(list, { showPaid: true, category: "iva" }).groups).toEqual([]);
  });

  it("deja en su lugar, resuelta y sin sumar, la que se marcó pagada en la visita", () => {
    const pinned = new Map([[pinKeyOf("p", "full"), { category: "full", pending: 1000 }]]);
    const view = informalView(list, { pinned });
    const roble = view.groups.find((g) => g.razon === "Comercial El Roble SpA");
    expect(roble.rows.map((r) => [r.doc.id, r.resolved])).toEqual([["b", false], ["a", false], ["p", true]]);
    expect([roble.total, roble.weight]).toEqual([1600, 2600]);
    expect(informalWithoutResolved(view).groups.find((g) => g.razon === "Comercial El Roble SpA").rows.map((r) => r.doc.id)).toEqual(["b", "a"]);
  });

  it("agrupa sin RUT por nombre y dice cuánto le debe a cada empresa", () => {
    const view = informalView([
      inv("a", { clientRut: "", clientName: "Juan Pérez" }),
      inv("b", { clientRut: "", clientName: "juan perez", companyId: "E2", amount: 3000 }),
    ]);
    expect(view.groups).toHaveLength(1);
    expect(view.groups[0].byCompany).toEqual([{ companyId: "E2", amount: 3000 }, { companyId: "E1", amount: 1000 }]);
  });
});
