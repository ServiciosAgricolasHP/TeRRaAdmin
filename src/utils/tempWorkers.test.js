import { describe, it, expect, vi } from "vitest";

// `tempWorkers` usa `inChosenCycles` de `payrollItem`, que importa helpers
// puros de `advancesService`, que importa `../firebase`.
vi.mock("../firebase", () => ({ db: {}, auth: { currentUser: null } }));

const { isTempRut, pendingTempWorkers } = await import("./tempWorkers");

const cycles = [
  {
    id: "C1",
    label: "Faena/Sub/Ciclo 4",
    labors: [
      { id: "L1", name: "Cosecha", type: "cosecha", workers: [{ id: "TEMP-1", rut: "TEMP-1", name: "Temporal Uno", isTemp: true }] },
      { id: "L2", name: "Poda", type: "main", workers: [{ id: "TEMP-1", rut: "TEMP-1", name: "Temporal Uno", isTemp: true }] },
    ],
  },
  {
    id: "C2",
    label: "Ciclo 9",
    labors: [{ id: "L9", name: "Raleo", type: "main", workers: [{ id: "TEMP-2", rut: "TEMP-2", name: "Temporal Dos", isTemp: true }] }],
  },
];

const wd = (over) => ({ cycleId: "C1", laborId: "L1", workerRut: "TEMP-1", date: "2026-12-22", amount: 1000, ...over });

const todoC1 = new Map([["C1", undefined]]);

describe("isTempRut", () => {
  it("reconoce el RUT de un temporal", () => {
    expect(isTempRut("TEMP-1759-ABCD")).toBe(true);
    expect(isTempRut("22329533-9")).toBe(false);
    expect(isTempRut(null)).toBe(false);
  });
});

describe("pendingTempWorkers", () => {
  it("devuelve los temporales con días pendientes, con su nombre y su monto", () => {
    const { workers, total } = pendingTempWorkers({ workdays: [wd(), wd({ date: "2026-12-23", amount: 500 })], chosen: todoC1, cycles });
    expect(workers).toHaveLength(1);
    expect(workers[0]).toMatchObject({ rut: "TEMP-1", name: "Temporal Uno", amount: 1500, dates: ["2026-12-22", "2026-12-23"] });
    expect(total).toBe(1500);
  });

  it("no cuenta a los trabajadores con RUT real", () => {
    const { workers, total } = pendingTempWorkers({ workdays: [wd({ workerRut: "22329533-9" })], chosen: todoC1, cycles });
    expect(workers).toEqual([]);
    expect(total).toBe(0);
  });

  it("no cuenta las jornadas que ya están en una nómina", () => {
    const { workers } = pendingTempWorkers({ workdays: [wd({ payrollId: "N1" })], chosen: todoC1, cycles });
    expect(workers).toEqual([]);
  });

  it("no cuenta los ciclos que la nómina no paga", () => {
    const { workers } = pendingTempWorkers({ workdays: [wd({ cycleId: "C2", laborId: "L9", workerRut: "TEMP-2" })], chosen: todoC1, cycles });
    expect(workers).toEqual([]);
  });

  it("no cuenta las labores destildadas del ciclo", () => {
    const chosen = new Map([["C1", ["L1"]]]);
    const { workers } = pendingTempWorkers({ workdays: [wd({ laborId: "L2" })], chosen, cycles });
    expect(workers).toEqual([]);
  });

  it("separa las labores de un temporal, de mayor a menor monto", () => {
    const { workers } = pendingTempWorkers({
      workdays: [wd({ amount: 300 }), wd({ laborId: "L2", amount: 900 })],
      chosen: todoC1,
      cycles,
    });
    expect(workers[0].labors.map((l) => [l.label, l.amount])).toEqual([
      ["Poda · Faena/Sub/Ciclo 4", 900],
      ["Cosecha · Faena/Sub/Ciclo 4", 300],
    ]);
  });

  it("cuenta una vez el día que tiene piso y producción", () => {
    const { workers } = pendingTempWorkers({
      workdays: [wd({ amount: 1000 }), wd({ amount: 200, pisoOnly: true })],
      chosen: todoC1,
      cycles,
    });
    expect(workers[0]).toMatchObject({ dates: ["2026-12-22"], amount: 1200 });
    expect(workers[0].labors[0].dates).toEqual(["2026-12-22"]);
  });

  it("ordena las fechas de cada labor", () => {
    const { workers } = pendingTempWorkers({
      workdays: [wd({ date: "2026-12-26" }), wd({ date: "2026-12-22" }), wd({ date: "2026-12-23" })],
      chosen: todoC1,
      cycles,
    });
    expect(workers[0].labors[0].dates).toEqual(["2026-12-22", "2026-12-23", "2026-12-26"]);
  });

  it("suma los montos de una labor de trato por sus tramos", () => {
    const cyclesTrato = [{ id: "C1", label: "Ciclo 4", labors: [{ id: "L1", name: "Amarre", type: "trato", workers: [] }] }];
    const { total } = pendingTempWorkers({
      workdays: [wd({ amount: 0, tiers: { a: { qty: 2, amount: 400 }, b: { qty: 1, amount: 600 } } })],
      chosen: todoC1,
      cycles: cyclesTrato,
    });
    expect(total).toBe(1000);
  });

  it("ordena los temporales de mayor a menor monto", () => {
    const chosen = new Map([["C1", undefined], ["C2", undefined]]);
    const { workers, total } = pendingTempWorkers({
      workdays: [wd({ amount: 100 }), wd({ cycleId: "C2", laborId: "L9", workerRut: "TEMP-2", amount: 700 })],
      chosen,
      cycles,
    });
    expect(workers.map((t) => t.name)).toEqual(["Temporal Dos", "Temporal Uno"]);
    expect(total).toBe(800);
  });

  it("deja el nombre vacío cuando el temporal ya no está en la labor", () => {
    const { workers } = pendingTempWorkers({ workdays: [wd({ workerRut: "TEMP-9" })], chosen: todoC1, cycles });
    expect(workers[0]).toMatchObject({ rut: "TEMP-9", name: "" });
  });

  it("sin ciclos ni jornadas no devuelve nada", () => {
    expect(pendingTempWorkers()).toEqual({ workers: [], total: 0 });
  });
});
