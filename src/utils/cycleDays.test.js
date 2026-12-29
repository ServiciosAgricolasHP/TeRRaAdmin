import { describe, it, expect } from "vitest";
import { orphanWorkdayDays, withDays } from "./cycleDays";

describe("orphanWorkdayDays", () => {
  const days = ["2026-12-22", "2026-12-23", "2026-12-26"];

  it("no devuelve nada cuando todas las jornadas caen en días del ciclo", () => {
    const workdays = [{ date: "2026-12-22" }, { date: "2026-12-26" }];
    expect(orphanWorkdayDays(workdays, days)).toEqual([]);
  });

  it("devuelve el día con jornadas que el ciclo no lista", () => {
    const workdays = [{ date: "2026-12-22" }, { date: "2026-12-24" }];
    expect(orphanWorkdayDays(workdays, days)).toEqual(["2026-12-24"]);
  });

  it("devuelve cada fecha una sola vez y en orden", () => {
    const workdays = [
      { date: "2026-12-25" },
      { date: "2026-12-24" },
      { date: "2026-12-24" },
      { date: "2026-12-22" },
    ];
    expect(orphanWorkdayDays(workdays, days)).toEqual(["2026-12-24", "2026-12-25"]);
  });

  it("ignora las jornadas sin fecha", () => {
    expect(orphanWorkdayDays([{ date: "" }, {}, null], days)).toEqual([]);
  });

  it("con el ciclo sin días, cada fecha con jornadas queda afuera", () => {
    expect(orphanWorkdayDays([{ date: "2026-12-22" }], [])).toEqual(["2026-12-22"]);
    expect(orphanWorkdayDays([{ date: "2026-12-22" }], undefined)).toEqual(["2026-12-22"]);
  });

  it("sin jornadas no devuelve nada", () => {
    expect(orphanWorkdayDays(undefined, days)).toEqual([]);
  });
});

describe("withDays", () => {
  it("agrega los días que faltan, ordenados", () => {
    expect(withDays(["2026-12-26", "2026-12-22"], ["2026-12-24"]))
      .toEqual(["2026-12-22", "2026-12-24", "2026-12-26"]);
  });

  it("no repite un día que ya estaba", () => {
    expect(withDays(["2026-12-22"], ["2026-12-22"])).toEqual(["2026-12-22"]);
  });

  it("deja la lista como está cuando no hay nada que agregar", () => {
    expect(withDays(["2026-12-22"], [])).toEqual(["2026-12-22"]);
    expect(withDays(["2026-12-22"], undefined)).toEqual(["2026-12-22"]);
  });

  it("parte de una lista vacía cuando el ciclo no tiene días", () => {
    expect(withDays(undefined, ["2026-12-22"])).toEqual(["2026-12-22"]);
  });
});
