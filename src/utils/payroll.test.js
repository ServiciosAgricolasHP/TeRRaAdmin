import { describe, it, expect } from "vitest";
import {
  aggregateWorkerAmounts,
  validateAccountNumber,
  splitBankAndCash,
  normalizeLeader,
  groupCashByLeader,
  payrollWorkdayIdsOf,
} from "./payroll";
import { buildBchileRows } from "./bankFormats/pagoFacilBchile";

const wd = (over = {}) => ({
  id: "c1__l1__1-9__2026-01-01",
  cycleId: "c1",
  laborId: "l1",
  workerRut: "1-9",
  workerId: "1-9",
  date: "2026-01-01",
  amount: 1000,
  ...over,
});

describe("aggregateWorkerAmounts", () => {
  // Calcula el bruto de la nómina, contra el que se descuentan los anticipos.
  const tipos = new Map([
    ["l1", "cosecha"],
    ["lTrato", "trato"],
  ]);

  it("suma por trabajador y desglosa por ciclo", () => {
    const [ana] = aggregateWorkerAmounts(
      [
        wd({ id: "a", amount: 1000, cycleId: "c1" }),
        wd({ id: "b", amount: 500, cycleId: "c1" }),
        wd({ id: "c", amount: 2000, cycleId: "c2" }),
      ],
      tipos,
    );
    expect(ana.total).toBe(3500);
    expect(ana.byCycle).toEqual({ c1: 1500, c2: 2000 });
    expect(ana.workdayIds).toEqual(["a", "b", "c"]);
  });

  it("separa a los trabajadores", () => {
    const res = aggregateWorkerAmounts(
      [wd({ workerRut: "1-9" }), wd({ workerRut: "2-7", workerId: "2-7", amount: 300 })],
      tipos,
    );
    expect(res).toHaveLength(2);
    expect(res.map((r) => r.total).sort((a, b) => a - b)).toEqual([300, 1000]);
  });

  it("junta en una entrada a quien tiene jornadas bajo dos RUT de la misma ficha", () => {
    // La ficha cambió de RUT: los días anteriores guardan el viejo.
    const res = aggregateWorkerAmounts(
      [
        wd({ id: "nuevo", workerRut: "2-7", workerId: "W1", cycleId: "c1", amount: 22000 }),
        wd({ id: "viejo", workerRut: "1-9", workerId: "W1", cycleId: "c2", amount: 22000 }),
        wd({ id: "otro", workerRut: "3-5", workerId: "W2", amount: 500 }),
      ],
      tipos,
    );
    expect(res).toHaveLength(2);
    expect(res[0]).toEqual({ rut: "2-7", workerId: "W1", total: 44000, byCycle: { c1: 22000, c2: 22000 }, workdayIds: ["nuevo", "viejo"] });
    expect(res[1]).toMatchObject({ rut: "3-5", workerId: "W2", total: 500 });
  });

  it("usa getTratoTierTotals para labores a trato", () => {
    const [r] = aggregateWorkerAmounts(
      [wd({ laborId: "lTrato", amount: 7777, tiers: { t0: { amount: 10 }, t1: { amount: 20 } } })],
      tipos,
    );
    // Dos tiers → se suman los tiers y el top-level se ignora.
    expect(r.total).toBe(30);
  });

  it("descarta workdays sin rut", () => {
    expect(aggregateWorkerAmounts([wd({ workerRut: "" })], tipos)).toEqual([]);
  });

  it("no rompe con una labor que no está en el mapa de tipos", () => {
    const [r] = aggregateWorkerAmounts([wd({ laborId: "desconocida", amount: 400 })], tipos);
    expect(r.total).toBe(400);
  });

  it("acumula workerId del primer workday que ve", () => {
    const [r] = aggregateWorkerAmounts(
      [wd({ workerId: "1-9", amount: 100 }), wd({ workerId: "otro", amount: 100 })],
      tipos,
    );
    expect(r.workerId).toBe("1-9");
  });

  // Los días en $0 entran a `workdayIds`: así quedan etiquetados con
  // `payrollId` y las cifras de "pagado / pendiente" del ciclo cierran.
  it("un workday en 0 entra igual en workdayIds", () => {
    const res = aggregateWorkerAmounts(
      [wd({ id: "cero", amount: 0 }), wd({ id: "vale", amount: 100 })],
      tipos,
    );
    expect(res[0].workdayIds).toEqual(["cero", "vale"]);
    expect(res[0].total).toBe(100);
  });

  it("un trabajador con todos los días en 0 aparece con total 0", () => {
    // Es el caso del sueldo mensual que marca asistencia: hay que poder
    // etiquetarle los días como pagados aunque no genere transferencia.
    const res = aggregateWorkerAmounts([wd({ id: "asist", amount: 0 })], tipos);
    expect(res).toHaveLength(1);
    expect(res[0].total).toBe(0);
    expect(res[0].workdayIds).toEqual(["asist"]);
  });

  it("ese trabajador no llega al archivo del banco", () => {
    // La otra mitad de la regla: entra a la nómina para que sus días queden
    // marcados, pero el banco rechaza una transferencia de $0.
    const [r] = aggregateWorkerAmounts([wd({ id: "asist", amount: 0 })], tipos);
    const filas = buildBchileRows([
      { rut: r.rut, name: "Mensual", amount: r.total, accountNumber: "1", accountType: 3, bankCode: "012" },
    ]);
    expect(filas).toEqual([]);
  });

  it("los montos negativos sí entran (no hay guard)", () => {
    const [r] = aggregateWorkerAmounts([wd({ amount: -500 })], tipos);
    expect(r.total).toBe(-500);
  });
});

describe("validateAccountNumber", () => {
  // Último filtro antes de que una transferencia salga a una cuenta escrita mal.
  it("no valida nada cuando el pago es en efectivo", () => {
    expect(validateAccountNumber("", "EFE")).toBe(null);
    expect(validateAccountNumber("basura!!", "efe")).toBe(null);
  });

  it("acepta cuentas razonables", () => {
    expect(validateAccountNumber("12345678", "012")).toBe(null);
    expect(validateAccountNumber("1234-5678", "001")).toBe(null);
    expect(validateAccountNumber("Cta. 00-123.456 78", "001")).toBe(null);
  });

  it("rechaza vacía, sin números, corta, larga y todo ceros", () => {
    expect(validateAccountNumber("", "012")).toBe("cuenta vacía");
    expect(validateAccountNumber("   ", "012")).toBe("cuenta vacía");
    expect(validateAccountNumber("EFECTIVO", "012")).toBe("no tiene números");
    expect(validateAccountNumber("123", "012")).toBe("muy corta (<4 dígitos)");
    expect(validateAccountNumber("1".repeat(21), "012")).toBe("demasiado larga");
    expect(validateAccountNumber("0000", "012")).toBe("todo ceros");
    expect(validateAccountNumber("00-00", "012")).toBe("todo ceros");
  });

  it("revisa el número limpio: sin guiones, puntos, espacios ni ceros de la izquierda", () => {
    expect(validateAccountNumber("1-2-3", "012")).toBe("muy corta (<4 dígitos)");
    expect(validateAccountNumber("1-2-3-4", "012")).toBe(null);
    expect(validateAccountNumber("0012", "012")).toBe("muy corta (<4 dígitos)");
    expect(validateAccountNumber(`000${"1".repeat(20)}`, "012")).toBe(null);
  });
});

describe("splitBankAndCash", () => {
  it("manda a efectivo solo el código EFE", () => {
    const items = [
      { rut: "1-9", bankCode: "EFE" },
      { rut: "2-7", bankCode: "012" },
      { rut: "3-5", bankCode: "" },
      { rut: "4-3", bankCode: undefined },
    ];
    const { bank, cash } = splitBankAndCash(items);
    expect(cash.map((i) => i.rut)).toEqual(["1-9"]);
    // Sin código de banco NO se asume efectivo: cae al lado de transferencia,
    // donde después validateAccountNumber lo marca como dato faltante.
    expect(bank.map((i) => i.rut)).toEqual(["2-7", "3-5", "4-3"]);
  });

  it("no pierde ni duplica items", () => {
    const items = Array.from({ length: 10 }, (_, i) => ({
      rut: String(i),
      bankCode: i % 3 === 0 ? "EFE" : "012",
    }));
    const { bank, cash } = splitBankAndCash(items);
    expect(bank.length + cash.length).toBe(items.length);
  });
});

describe("normalizeLeader / groupCashByLeader", () => {
  it("fusiona líderes que solo difieren en mayúsculas o espacios", () => {
    expect(normalizeLeader(" grupo oliver ")).toBe("GRUPO OLIVER");
    const grupos = groupCashByLeader([
      { rut: "1-9", groupLeader: "Grupo Oliver", amount: 1000 },
      { rut: "2-7", groupLeader: "GRUPO OLIVER", amount: 2000 },
      { rut: "3-5", groupLeader: " grupo oliver", amount: 500 },
    ]);
    expect(grupos).toHaveLength(1);
    expect(grupos[0].total).toBe(3500);
    expect(grupos[0].items).toHaveLength(3);
  });

  it("junta a los que no tienen líder en un grupo propio", () => {
    const grupos = groupCashByLeader([
      { rut: "1-9", groupLeader: "", amount: 100 },
      { rut: "2-7", groupLeader: null, amount: 200 },
      { rut: "3-5", amount: 300 },
    ]);
    expect(grupos).toHaveLength(1);
    expect(grupos[0].leader).toBe("Sin líder");
    expect(grupos[0].total).toBe(600);
  });

  it("ordena alfabéticamente para que el orden de impresión sea estable", () => {
    const grupos = groupCashByLeader([
      { groupLeader: "ZETA", amount: 1 },
      { groupLeader: "ALFA", amount: 1 },
      { groupLeader: "MEDIO", amount: 1 },
    ]);
    expect(grupos.map((g) => g.leader)).toEqual(["ALFA", "MEDIO", "ZETA"]);
  });

  it("los montos no numéricos suman cero en vez de dar NaN", () => {
    const [g] = groupCashByLeader([
      { groupLeader: "A", amount: "x" },
      { groupLeader: "A", amount: 500 },
    ]);
    expect(g.total).toBe(500);
  });
});

describe("payrollWorkdayIdsOf", () => {
  it("junta las jornadas de las personas, también la que no tiene ninguna", () => {
    const payroll = { items: [{ workdayIds: ["a", "b"] }, { workdayIds: [] }, { workdayIds: ["c"] }], workdayIds: ["viejo"] };
    expect(payrollWorkdayIdsOf(payroll)).toEqual(["a", "b", "c"]);
    expect(payrollWorkdayIdsOf({ items: [{ workdayIds: [] }], workdayIds: ["viejo"] })).toEqual([]);
  });

  it("si ninguna persona trae la lista, usa la de la nómina", () => {
    expect(payrollWorkdayIdsOf({ items: [{ rut: "1-9" }], workdayIds: ["a"] })).toEqual(["a"]);
    expect(payrollWorkdayIdsOf({})).toEqual([]);
    expect(payrollWorkdayIdsOf(null)).toEqual([]);
  });
});
