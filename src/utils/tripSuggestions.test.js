import { describe, it, expect } from "vitest";
import { rateSuggestion, routeSuggestions, sameRoute, tripSuggestions } from "./tripSuggestions";

const stamp = (seconds) => ({ seconds, nanoseconds: 0 });

describe("routeSuggestions", () => {
  it("sin vueltas no sugiere ningún recorrido", () => {
    expect(routeSuggestions([])).toEqual([]);
    expect(routeSuggestions()).toEqual([]);
  });

  it("pone primero el recorrido de la vuelta más reciente", () => {
    const trips = [
      { date: "2026-12-01", lugar: "C.Alto", destino: "Purranque" },
      { date: "2026-12-05", lugar: "C.Alto", destino: "Fresia" },
      { date: "2026-11-20", lugar: "Osorno", destino: "Fresia" },
    ];
    expect(routeSuggestions(trips).map((r) => r.destino)).toEqual(["Fresia", "Purranque", "Fresia"]);
    expect(routeSuggestions(trips)[0]).toMatchObject({ lugar: "C.Alto", destino: "Fresia", date: "2026-12-05" });
  });

  it("dentro del mismo día manda la vuelta creada después", () => {
    const trips = [
      { date: "2026-12-05", lugar: "C.Alto", destino: "Purranque", createdAt: stamp(100) },
      { date: "2026-12-05", lugar: "C.Alto", destino: "Fresia", createdAt: stamp(200) },
    ];
    expect(routeSuggestions(trips)[0].destino).toBe("Fresia");
  });

  it("cuenta las vueltas que repiten el recorrido sin distinguir mayúsculas", () => {
    const trips = [
      { date: "2026-12-05", lugar: "C.Alto", destino: "Fresia" },
      { date: "2026-12-04", lugar: "c.alto", destino: "FRESIA" },
      { date: "2026-12-03", lugar: "C.Alto", destino: "Fresia" },
    ];
    const routes = routeSuggestions(trips);
    expect(routes).toHaveLength(1);
    expect(routes[0]).toMatchObject({ lugar: "C.Alto", destino: "Fresia", date: "2026-12-05", count: 3 });
  });

  it("deja fuera las vueltas sin lugar ni destino", () => {
    const trips = [
      { date: "2026-12-05", lugar: "", destino: "" },
      { date: "2026-12-04", lugar: "  ", destino: null },
      { date: "2026-12-03", lugar: "C.Alto", destino: "" },
    ];
    expect(routeSuggestions(trips)).toEqual([{ lugar: "C.Alto", destino: "", date: "2026-12-03", count: 1 }]);
  });

  it("devuelve como mucho los recorridos del límite", () => {
    const trips = [
      { date: "2026-12-05", lugar: "A", destino: "B" },
      { date: "2026-12-04", lugar: "C", destino: "D" },
      { date: "2026-12-03", lugar: "E", destino: "F" },
      { date: "2026-12-02", lugar: "G", destino: "H" },
    ];
    expect(routeSuggestions(trips, { limit: 2 })).toHaveLength(2);
    expect(routeSuggestions(trips, { limit: 0 })).toEqual([]);
  });
});

describe("rateSuggestion", () => {
  const trips = [
    { date: "2026-12-05", carrierId: "c1", rate: 30000 },
    { date: "2026-12-04", carrierId: "c2", rate: 18000 },
    { date: "2026-12-03", carrierId: "c1", rate: 25000 },
  ];

  it("toma la tarifa de la última vuelta del mismo transportista", () => {
    expect(rateSuggestion(trips, "c1")).toEqual({ rate: 30000, date: "2026-12-05" });
    expect(rateSuggestion(trips, "c2")).toEqual({ rate: 18000, date: "2026-12-04" });
  });

  it("sin transportista o sin vueltas suyas no sugiere tarifa", () => {
    expect(rateSuggestion(trips, "")).toBeNull();
    expect(rateSuggestion(trips, "c9")).toBeNull();
  });

  it("salta las vueltas en cero y sigue con la anterior", () => {
    const withZero = [{ date: "2026-12-06", carrierId: "c1", rate: 0 }, ...trips];
    expect(rateSuggestion(withZero, "c1")).toEqual({ rate: 30000, date: "2026-12-05" });
  });
});

describe("tripSuggestions", () => {
  it("entrega los recorridos y la tarifa del transportista elegido", () => {
    const trips = [
      { date: "2026-12-05", carrierId: "c1", rate: 30000, lugar: "C.Alto", destino: "Fresia" },
      { date: "2026-12-04", carrierId: "c2", rate: 18000, lugar: "Osorno", destino: "Fresia" },
    ];
    const { routes, rate } = tripSuggestions(trips, { carrierId: "c2" });
    expect(routes[0].lugar).toBe("C.Alto");
    expect(rate).toEqual({ rate: 18000, date: "2026-12-04" });
  });

  it("sin vueltas entrega las sugerencias vacías", () => {
    expect(tripSuggestions()).toEqual({ routes: [], rate: null });
  });
});

describe("sameRoute", () => {
  it("compara lugar y destino sin distinguir mayúsculas ni espacios", () => {
    expect(sameRoute({ lugar: "C.Alto", destino: "Fresia" }, { lugar: " c.alto ", destino: "FRESIA" })).toBe(true);
    expect(sameRoute({ lugar: "C.Alto", destino: "Fresia" }, { lugar: "C.Alto", destino: "Osorno" })).toBe(false);
    expect(sameRoute({ lugar: "", destino: "" }, { lugar: null, destino: undefined })).toBe(true);
  });
});
