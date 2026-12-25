import { describe, it, expect } from "vitest";
import {
  counterpartyLine,
  cycleCounterparty,
  cycleCounterpartyRut,
  needsPreviousCounterparty,
  previousCycleId,
} from "./cycleCounterparty";

const UNA = { rut: "76123456-0", name: "Agrícola Los Robles" };
const OTRA = { rut: "77654321-5", name: "Exportadora Los Robles" };
const JOB = { counterparties: [UNA, OTRA] };
const SUBJOB = { counterpartyRut: OTRA.rut };

describe("la contraparte que cobra un ciclo", () => {
  it("toma la primera contraparte de la faena cuando nadie eligió ninguna", () => {
    expect(cycleCounterpartyRut({ job: JOB, subjob: {} })).toBe(UNA.rut);
  });

  it("prefiere la contraparte elegida en la subfaena", () => {
    expect(cycleCounterpartyRut({ job: JOB, subjob: SUBJOB })).toBe(OTRA.rut);
  });

  it("toma la del ciclo anterior antes que la de la subfaena", () => {
    expect(cycleCounterpartyRut({ previousSaved: UNA.rut, job: JOB, subjob: SUBJOB })).toBe(UNA.rut);
  });

  it("toma la que eligió el ciclo antes que cualquier otra", () => {
    expect(cycleCounterpartyRut({ saved: OTRA.rut, previousSaved: UNA.rut, job: JOB, subjob: {} })).toBe(OTRA.rut);
  });

  it("respeta el 'No mostrar' del ciclo y el heredado del anterior", () => {
    expect(cycleCounterpartyRut({ saved: "", job: JOB, subjob: SUBJOB })).toBe("");
    expect(cycleCounterpartyRut({ previousSaved: "", job: JOB, subjob: SUBJOB })).toBe("");
  });

  it("queda vacía en una faena sin contrapartes", () => {
    expect(cycleCounterpartyRut({ job: {}, subjob: {} })).toBe("");
  });

  it("guarda el RUT sin puntos", () => {
    expect(cycleCounterpartyRut({ saved: "76.123.456-0", job: JOB, subjob: {} })).toBe(UNA.rut);
  });
});

describe("cuándo se mira el ciclo anterior", () => {
  it("se mira solo si el ciclo no tiene contraparte y la faena tiene más de una", () => {
    expect(needsPreviousCounterparty(JOB, undefined)).toBe(true);
    expect(needsPreviousCounterparty(JOB, OTRA.rut)).toBe(false);
    expect(needsPreviousCounterparty(JOB, "")).toBe(false);
    expect(needsPreviousCounterparty({ counterparties: [UNA] }, undefined)).toBe(false);
    expect(needsPreviousCounterparty({}, undefined)).toBe(false);
  });
});

describe("el ciclo anterior de la misma subfaena", () => {
  // `createdAt` como lo entrega Firestore.
  const at = (seconds) => ({ seconds, nanoseconds: 0 });
  const cycle = (id, seconds, extra = {}) => ({ id, createdAt: seconds ? at(seconds) : undefined, faenaId: "F1", subfaenaId: "S1", ...extra });
  const CYCLES = [
    cycle("c1", 1000),
    cycle("c2", 2000),
    cycle("c4", 4000),
    cycle("otra-subfaena", 3000, { subfaenaId: "S2" }),
    cycle("otra-faena", 3000, { faenaId: "F2" }),
  ];

  it("es el más nuevo de los creados antes que él, de la misma faena y subfaena", () => {
    expect(previousCycleId(CYCLES, cycle("c3", 3000))).toBe("c2");
  });

  it("es el más nuevo de todos cuando el ciclo no tiene fecha de creación", () => {
    expect(previousCycleId(CYCLES, cycle("c3", undefined))).toBe("c4");
  });

  it("queda vacío cuando es el primer ciclo de la subfaena", () => {
    expect(previousCycleId(CYCLES, cycle("c0", 500))).toBe("");
    expect(previousCycleId([], cycle("c3", 3000))).toBe("");
  });
});

describe("cómo se muestra la contraparte", () => {
  it("muestra la razón social y el RUT con puntos", () => {
    expect(counterpartyLine(cycleCounterparty(UNA.rut, JOB))).toBe("Agrícola Los Robles · 76.123.456-0");
  });

  it("un RUT que ya no está en la faena va solo con su RUT", () => {
    const cp = cycleCounterparty("12345678-5", JOB);
    expect(cp.inJob).toBe(false);
    expect(counterpartyLine(cp)).toBe("12.345.678-5");
  });

  it("sin contraparte no hay línea", () => {
    expect(cycleCounterparty("", JOB)).toBe(null);
    expect(counterpartyLine(null)).toBe("");
  });
});
