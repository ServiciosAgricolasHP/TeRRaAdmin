import { describe, expect, it } from "vitest";
import { buildCheckContext } from "./checkContext";
import {
  duplicateWorkdays,
  longStreaks,
  outlierQuantities,
  outOfCycleDates,
  overtimeWithoutBase,
  sameDayLabors,
  staleQrSync,
  zeroAmountWorkdays,
} from "./workdayChecks";

const cycles = [
  {
    id: "c1",
    label: "Ciclo Uno",
    days: ["2026-11-03", "2026-11-04", "2026-11-05"],
    labors: [
      { id: "cos", name: "Cosecha", type: "cosecha" },
      { id: "poda", name: "Poda", type: "main" },
      { id: "sup", name: "Supervisión", type: "supervision", workers: [{ rut: "3-3", monthly: true }] },
    ],
  },
  { id: "c2", label: "Ciclo Dos", days: [], labors: [{ id: "riego", name: "Riego", type: "main" }, { id: "cos2", name: "Cosecha", type: "cosecha" }] },
];
const workers = [
  { id: "1-9", rut: "1-9", name: "ANA PÉREZ", rutHistory: ["100-1"] },
  { id: "2-7", rut: "2-7", name: "LUIS SOTO" },
  { id: "3-3", rut: "3-3", name: "EVA ROJAS" },
];

const wd = (cycleId, laborId, rut, date, extra = {}) => ({
  id: [cycleId, laborId, rut, date, extra.ck].filter(Boolean).join("__"),
  cycleId,
  laborId,
  workerRut: rut,
  date,
  qty: 10,
  amount: 1000,
  ...extra,
});

const ctxOf = (workdays, openWorkdays = [], extra = {}) =>
  buildCheckContext({ items: [], workdays, openWorkdays, cycles, workers, payrolls: [{ id: "p0", name: "Nómina Vieja" }], today: "2026-11-17", ...extra });

describe("duplicateWorkdays", () => {
  it("marca la misma jornada guardada con el RUT anterior y el vigente", () => {
    const res = duplicateWorkdays(ctxOf([wd("c1", "poda", "1-9", "2026-11-03"), wd("c1", "poda", "100-1", "2026-11-03")]));
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({ person: "1-9", severity: "red" });
    // Una fila por copia, con lo que paga cada una: es la plata que se paga dos veces.
    expect(res[0].rows).toEqual([
      ["03-nov", "Poda", "Ciclo Uno", "$1.000", "en esta nómina"],
      ["03-nov", "Poda", "Ciclo Uno", "$1.000", "en esta nómina"],
    ]);
  });

  it("no marca dos envases distintos de la misma cosecha", () => {
    const res = duplicateWorkdays(ctxOf([wd("c1", "cos", "1-9", "2026-11-03", { ck: "1_1" }), wd("c1", "cos", "1-9", "2026-11-03", { ck: "1_2" })]));
    expect(res).toEqual([]);
  });

  it("no marca la cosecha y su piso", () => {
    const res = duplicateWorkdays(ctxOf([wd("c1", "cos", "1-9", "2026-11-03", { ck: "1_1" }), wd("c1", "cos", "1-9", "2026-11-03", { ck: "_piso" })]));
    expect(res).toEqual([]);
  });

  it("una copia en otra nómina va con su monto y de dónde es", () => {
    const res = duplicateWorkdays(
      ctxOf([wd("c1", "poda", "1-9", "2026-11-03", { amount: 25000 })], [wd("c1", "poda", "100-1", "2026-11-03", { amount: 20000, payrollId: "p0" })]),
    );
    expect(res[0].rows).toEqual([
      ["03-nov", "Poda", "Ciclo Uno", "$25.000", "en esta nómina"],
      ["03-nov", "Poda", "Ciclo Uno", "$20.000", "en Nómina Vieja"],
    ]);
  });

  it("ignora un duplicado que no toca la nómina", () => {
    const res = duplicateWorkdays(ctxOf([], [wd("c1", "poda", "1-9", "2026-11-03"), wd("c1", "poda", "100-1", "2026-11-03")]));
    expect(res).toEqual([]);
  });
});

describe("sameDayLabors", () => {
  it("dos labores al día el mismo día son rojas, también contra otra nómina", () => {
    const res = sameDayLabors(ctxOf([wd("c1", "poda", "1-9", "2026-11-03")], [wd("c2", "riego", "1-9", "2026-11-03", { payrollId: "p0" })]));
    expect(res[0].severity).toBe("red");
    expect(res[0].rows).toEqual([
      ["03-nov", "Poda", "Ciclo Uno", "$1.000", "en esta nómina"],
      ["03-nov", "Riego", "Ciclo Dos", "$1.000", "en Nómina Vieja"],
    ]);
    expect(res[0].lines[0]).toBe("03-nov · Poda · Ciclo Uno · $1.000 · en esta nómina");
  });

  it("cosecha en dos ciclos el mismo día es naranja", () => {
    const res = sameDayLabors(ctxOf([wd("c1", "cos", "1-9", "2026-11-03", { ck: "1_1" })], [wd("c2", "cos2", "1-9", "2026-11-03", { ck: "1_1" })]));
    expect(res[0].severity).toBe("orange");
    expect(res[0].rows[1]).toEqual(["03-nov", "Cosecha", "Ciclo Dos", "$1.000", "pendiente"]);
  });

  it("cada labor va con lo que paga ese día: sus envases y su piso", () => {
    const own = [
      wd("c1", "cos", "1-9", "2026-11-03", { ck: "1_1", amount: 12000 }),
      wd("c1", "cos", "1-9", "2026-11-03", { ck: "2_1", amount: 3000 }),
      wd("c1", "cos", "1-9", "2026-11-03", { ck: "_piso", qty: 0, amount: 5000 }),
      wd("c1", "poda", "1-9", "2026-11-03", { amount: 25000 }),
    ];
    const [res] = sameDayLabors(ctxOf(own));
    expect(res.rows).toEqual([
      ["03-nov", "Cosecha", "Ciclo Uno", "$20.000", "en esta nómina"],
      ["03-nov", "Poda", "Ciclo Uno", "$25.000", "en esta nómina"],
    ]);
  });

  it("una labor que ese día no paga nada no es un día pagado", () => {
    const res = sameDayLabors(ctxOf([wd("c1", "poda", "1-9", "2026-11-03"), wd("c2", "riego", "1-9", "2026-11-03", { amount: 0 })]));
    expect(res).toEqual([]);
  });

  it("con tres labores, la que no paga queda fuera y las otras dos se marcan", () => {
    const own = [
      wd("c1", "poda", "1-9", "2026-11-03"),
      wd("c2", "riego", "1-9", "2026-11-03", { amount: 0 }),
      wd("c1", "sup", "1-9", "2026-11-03", { amount: 2000 }),
    ];
    const [res] = sameDayLabors(ctxOf(own));
    expect(res.severity).toBe("red");
    expect(res.rows.map((cells) => cells[1])).toEqual(["Poda", "Supervisión"]);
  });

  it("solo el piso de una labor no cuenta como trabajar en ella", () => {
    const own = [wd("c1", "poda", "1-9", "2026-11-03"), wd("c1", "cos", "1-9", "2026-11-03", { ck: "_piso", qty: 0, amount: 5000 })];
    expect(sameDayLabors(ctxOf(own))).toEqual([]);
  });

  it("varios envases y el piso de una sola cosecha no cuentan como dos labores", () => {
    const res = sameDayLabors(
      ctxOf([wd("c1", "cos", "1-9", "2026-11-03", { ck: "1_1" }), wd("c1", "cos", "1-9", "2026-11-03", { ck: "2_1" }), wd("c1", "cos", "1-9", "2026-11-03", { ck: "_piso" })]),
    );
    expect(res).toEqual([]);
  });

  it("dos labores de otras nóminas no son de esta", () => {
    const res = sameDayLabors(ctxOf([], [wd("c1", "poda", "1-9", "2026-11-03"), wd("c2", "riego", "1-9", "2026-11-03")]));
    expect(res).toEqual([]);
  });
});

describe("zeroAmountWorkdays", () => {
  it("cosecha con cantidad y sin monto: falta el precio", () => {
    const res = zeroAmountWorkdays(ctxOf([wd("c1", "cos", "1-9", "2026-11-03", { ck: "1_1", qty: 150, amount: 0 })]));
    expect(res[0].severity).toBe("red");
    expect(res[0].lines[0]).toContain("150 sin monto");
  });

  it("una jornada al día en $0", () => {
    const res = zeroAmountWorkdays(ctxOf([wd("c1", "poda", "2-7", "2026-11-03", { amount: 0 })]));
    expect(res[0].lines[0]).toContain("jornada en $0");
  });

  it("no marca la asistencia de un sueldo mensual, aunque el JSON no traiga attendanceOnly", () => {
    expect(zeroAmountWorkdays(ctxOf([wd("c1", "sup", "3-3", "2026-11-03", { amount: 0 })]))).toEqual([]);
    expect(zeroAmountWorkdays(ctxOf([wd("c1", "poda", "2-7", "2026-11-03", { amount: 0, attendanceOnly: true })]))).toEqual([]);
  });

  it("no marca una cosecha vacía ni lo que no está en la nómina", () => {
    expect(zeroAmountWorkdays(ctxOf([wd("c1", "cos", "1-9", "2026-11-03", { ck: "1_1", qty: 0, amount: 0 })]))).toEqual([]);
    expect(zeroAmountWorkdays(ctxOf([], [wd("c1", "poda", "2-7", "2026-11-03", { amount: 0 })]))).toEqual([]);
  });
});

describe("outlierQuantities", () => {
  const peers = ["4-1", "5-1", "6-1", "7-1"].map((r) => wd("c1", "cos", r, "2026-11-03", { ck: "1_1", qty: 150 }));

  it("marca una cantidad sobre 3 veces la mediana del día", () => {
    const res = outlierQuantities(ctxOf([wd("c1", "cos", "1-9", "2026-11-03", { ck: "1_1", qty: 1500 })], peers));
    expect(res).toHaveLength(1);
    expect(res[0].lines[0]).toContain("1.500, la mediana del día es 150");
  });

  it("no compara con menos de 5 jornadas", () => {
    const res = outlierQuantities(ctxOf([wd("c1", "cos", "1-9", "2026-11-03", { ck: "1_1", qty: 1500 })], peers.slice(0, 3)));
    expect(res).toEqual([]);
  });

  it("compara cada envase por separado", () => {
    const res = outlierQuantities(ctxOf([wd("c1", "cos", "1-9", "2026-11-03", { ck: "2_2", qty: 1500 })], peers));
    expect(res).toEqual([]);
  });

  it("en una labor al día compara el monto", () => {
    const daily = ["4-1", "5-1", "6-1", "7-1"].map((r) => wd("c1", "poda", r, "2026-11-03", { amount: 25000 }));
    const res = outlierQuantities(ctxOf([wd("c1", "poda", "1-9", "2026-11-03", { amount: 250000 })], daily));
    expect(res[0].lines[0]).toContain("$250.000");
  });
});

describe("outOfCycleDates", () => {
  it("marca una fecha fuera de los días del ciclo y una futura", () => {
    const res = outOfCycleDates(ctxOf([wd("c1", "poda", "1-9", "2026-11-09"), wd("c1", "poda", "1-9", "2026-12-01")]));
    expect(res[0].lines).toEqual([expect.stringContaining("fuera de los días del ciclo"), expect.stringContaining("fecha futura")]);
  });

  it("un ciclo sin la lista de días solo revisa las futuras", () => {
    expect(outOfCycleDates(ctxOf([wd("c2", "riego", "1-9", "2026-11-09")]))).toEqual([]);
  });
});

describe("longStreaks", () => {
  const days = (from, n) => Array.from({ length: n }, (_, i) => `2026-11-${String(from + i).padStart(2, "0")}`);

  it("marca 7 días seguidos, contando los de otros ciclos", () => {
    const own = days(1, 4).map((d) => wd("c2", "riego", "1-9", d));
    const other = days(5, 3).map((d) => wd("c2", "cos2", "1-9", d, { ck: "1_1" }));
    const res = longStreaks(ctxOf(own, other));
    expect(res[0]).toMatchObject({ severity: "info", lines: ["7 días seguidos: 01-nov a 07-nov"] });
  });

  it("6 días seguidos no se marcan", () => {
    expect(longStreaks(ctxOf(days(1, 6).map((d) => wd("c2", "riego", "1-9", d))))).toEqual([]);
  });

  it("los días seguidos que no tocan la nómina no se marcan", () => {
    const other = days(1, 8).map((d) => wd("c2", "riego", "1-9", d));
    expect(longStreaks(ctxOf([wd("c2", "riego", "1-9", "2026-11-20")], other))).toEqual([]);
  });
});

describe("staleQrSync", () => {
  const prefix = (extra = {}) => ({ id: "HP", cycleId: "c1", laborId: "cos", ...extra });
  const own = [wd("c1", "cos", "1-9", "2026-11-04", { ck: "1_1" }), wd("c1", "cos", "2-7", "2026-11-05", { ck: "1_1" })];

  it("avisa por prefijo si se sincronizó el último día que paga la nómina o antes", () => {
    const res = staleQrSync(ctxOf(own, [], { prefixes: [prefix({ lastSync: { at: "2026-11-05T15:00:00Z" } })] }));
    expect(res).toEqual([
      {
        general: "HP",
        label: "Prefijo QR HP",
        severity: "orange",
        lines: ["La última sincronización de HP fue el 05-nov y la nómina paga Cosecha · Ciclo Uno hasta el 05-nov: puede haber pesajes que no llegaron. Se sincroniza en Pesajes QR."],
      },
    ]);
  });

  it("un prefijo que nunca se sincronizó también avisa", () => {
    const [res] = staleQrSync(ctxOf(own, [], { prefixes: [prefix()] }));
    expect(res.lines[0]).toMatch(/^HP nunca se ha sincronizado/);
  });

  it("no avisa si se sincronizó después, si el prefijo está apagado o apunta a otra labor", () => {
    expect(staleQrSync(ctxOf(own, [], { prefixes: [prefix({ lastSync: { at: "2026-11-06T15:00:00Z" } })] }))).toEqual([]);
    expect(staleQrSync(ctxOf(own, [], { prefixes: [prefix({ active: false })] }))).toEqual([]);
    expect(staleQrSync(ctxOf(own, [], { prefixes: [prefix({ laborId: "poda" })] }))).toEqual([]);
  });

  it("sin la lista de prefijos no revisa, y el piso no cuenta como un día pagado", () => {
    expect(staleQrSync(ctxOf(own))).toEqual([]);
    const floorOnly = [wd("c1", "cos", "1-9", "2026-11-09", { ck: "_piso" })];
    expect(staleQrSync(ctxOf(floorOnly, [], { prefixes: [prefix({ lastSync: { at: "2026-11-06T15:00:00Z" } })] }))).toEqual([]);
  });
});

describe("overtimeWithoutBase", () => {
  // El ciclo de las jornadas con horas extras: el martes va normal, el jueves
  // solo con horas extras y el viernes es feriado.
  const heCycles = [
    {
      id: "c3",
      label: "Ciclo HE",
      days: ["2026-11-03", "2026-11-05", "2026-11-06", "2026-11-07"],
      labors: [
        { id: "he", name: "Jornadas HE", type: "tratoHE" },
        { id: "poda", name: "Poda", type: "main" },
      ],
      dayPrices: {
        he: {
          "2026-11-05": { "0_0": { price: 25000, mode: "overtimeOnly" } },
          "2026-11-06": { "0_0": { price: 25000, mode: "normal", isHoliday: true } },
        },
      },
    },
  ];
  const heCtx = (workdays, openWorkdays = []) => ctxOf(workdays, openWorkdays, { cycles: heCycles });
  const he = (rut, date, extra = {}) => wd("c3", "he", rut, date, { qty: 0, amount: 14000, overtimeHours: 4, ...extra });

  it("un día normal con horas extras y la base en $0 es rojo", () => {
    const [res] = overtimeWithoutBase(heCtx([he("1-9", "2026-11-03")]));
    expect(res.severity).toBe("red");
    expect(res.rows).toEqual([["03-nov", "día normal", "Jornadas HE", "Ciclo HE", "4 h", "$14.000"]]);
  });

  it("un feriado y un fin de semana quedan en naranja: esos días van solo con horas extras", () => {
    const [res] = overtimeWithoutBase(heCtx([he("1-9", "2026-11-06"), he("1-9", "2026-11-07")]));
    expect(res.severity).toBe("orange");
    expect(res.rows.map((cells) => [cells[0], cells[1]])).toEqual([
      ["06-nov", "feriado"],
      ["07-nov", "fin de semana"],
    ]);
  });

  it("no marca la jornada que trae su base", () => {
    expect(overtimeWithoutBase(heCtx([he("1-9", "2026-11-03", { qty: 25000, amount: 39000 })]))).toEqual([]);
  });

  it("no marca el día que el ciclo dejó solo con horas extras", () => {
    expect(overtimeWithoutBase(heCtx([he("1-9", "2026-11-05")]))).toEqual([]);
    // Tampoco cuenta como base el monto que haya quedado en la jornada.
    expect(overtimeWithoutBase(heCtx([he("1-9", "2026-11-05", { qty: 25000 })]))).toEqual([]);
  });

  it("no marca el día en que la jornada está en otra labor, aunque la pague otra nómina", () => {
    expect(overtimeWithoutBase(heCtx([he("1-9", "2026-11-03"), wd("c3", "poda", "1-9", "2026-11-03")]))).toEqual([]);
    const otra = [wd("c3", "poda", "1-9", "2026-11-03", { payrollId: "p0" })];
    expect(overtimeWithoutBase(heCtx([he("1-9", "2026-11-03")], otra))).toEqual([]);
  });

  it("no marca una jornada sin horas extras ni una que la nómina no paga", () => {
    expect(overtimeWithoutBase(heCtx([he("1-9", "2026-11-03", { overtimeHours: 0, amount: 0 })]))).toEqual([]);
    expect(overtimeWithoutBase(heCtx([], [he("1-9", "2026-11-03")]))).toEqual([]);
  });
});
