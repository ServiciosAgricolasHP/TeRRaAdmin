import { describe, it, expect } from "vitest";
import { ageOn, dmyOf, formatDayLabel, localIsoDate, monthCells } from "./dates";

describe("localIsoDate", () => {
  it("usa el día local, también de noche", () => {
    // 23:30 hora local: en UTC ya sería el día siguiente en Chile.
    expect(localIsoDate(new Date(2026, 9, 9, 23, 30))).toBe("2026-10-09");
    expect(localIsoDate(new Date(2026, 9, 9, 0, 5))).toBe("2026-10-09");
  });

  it("rellena mes y día con cero", () => {
    expect(localIsoDate(new Date(2026, 0, 5, 12))).toBe("2026-01-05");
  });

  it("acepta un timestamp", () => {
    expect(localIsoDate(new Date(2026, 11, 31, 22).getTime())).toBe("2026-12-31");
  });

  it("devuelve vacío con una fecha inválida", () => {
    expect(localIsoDate(new Date("no es fecha"))).toBe("");
  });
});

describe("monthCells", () => {
  it("arma el mes con la semana desde el lunes y completa las semanas", () => {
    const oct = monthCells("2026-10");
    expect(oct.slice(0, 4)).toEqual([null, null, null, "2026-10-01"]);
    expect(oct.indexOf("2026-10-05") % 7).toBe(0);
    expect(oct.length % 7).toBe(0);
    expect(oct.filter(Boolean)).toHaveLength(31);
    expect(monthCells("2026-02").filter(Boolean)).toHaveLength(28);
    expect(monthCells("2026-06")[0]).toBe("2026-06-01");
  });
});
describe("dmyOf", () => {
  it("da vuelta una fecha ISO", () => {
    expect(dmyOf("2026-10-05")).toBe("05-10-2026");
  });

  it("lo que no es una fecha vuelve tal cual, y sin fecha, vacío", () => {
    expect(dmyOf("octubre")).toBe("octubre");
    expect(dmyOf("")).toBe("");
    expect(dmyOf(null)).toBe("");
  });
});

describe("ageOn", () => {
  it("cuenta los años cumplidos a esa fecha", () => {
    expect(ageOn("2008-12-28", "2026-12-28")).toBe(18);
    expect(ageOn("2008-12-29", "2026-12-28")).toBe(17);
    expect(ageOn("1990-03-05", "2026-12-28")).toBe(36);
  });

  it("el 29 de febrero se cumple el 1 de marzo en un año no bisiesto", () => {
    expect(ageOn("2008-02-29", "2026-02-28")).toBe(17);
    expect(ageOn("2008-02-29", "2026-03-01")).toBe(18);
    expect(ageOn("2008-02-29", "2028-02-29")).toBe(20);
  });

  it("sin una fecha válida, o con el nacimiento después, es null", () => {
    expect(ageOn("", "2026-12-28")).toBeNull();
    expect(ageOn("2008-12-28", "")).toBeNull();
    expect(ageOn("28-12-2008", "2026-12-28")).toBeNull();
    expect(ageOn("2027-01-01", "2026-12-28")).toBeNull();
  });
});

describe("formatDayLabel", () => {
  it("nombra el día con su día de la semana", () => {
    expect(formatDayLabel("2026-10-05")).toBe("Lun 05/10");
    expect(formatDayLabel("2026-10-11")).toBe("Dom 11/10");
  });

  it("lo que no es una fecha vuelve tal cual", () => {
    expect(formatDayLabel("")).toBe("");
    expect(formatDayLabel(null)).toBe("");
    expect(formatDayLabel("sin fecha")).toBe("sin fecha");
  });
});
