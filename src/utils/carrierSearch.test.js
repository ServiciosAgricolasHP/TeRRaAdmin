import { describe, it, expect } from "vitest";
import { carrierMatchesSearch, filterCarriers } from "./carrierSearch";

const rios = {
  id: "k1",
  alias: "Ríos",
  name: "Transportes Ríos Ltda.",
  vehicles: [{ alias: "Camión grande", plate: "ABCD12" }, { alias: "Tolva" }],
  bank: { holderName: "Juan Pérez", holderRut: "11111111-1" },
};
const norte = { id: "k2", alias: "Furgón Norte", name: "Transportes del Norte", vehicles: [] };

describe("carrierMatchesSearch", () => {
  it("sin nada escrito calzan todos", () => {
    expect(carrierMatchesSearch(rios, "")).toBe(true);
    expect(carrierMatchesSearch(rios, "   ")).toBe(true);
  });

  it("calza por el alias y por el nombre, sin importar tildes ni mayúsculas", () => {
    expect(carrierMatchesSearch(rios, "rios")).toBe(true);
    expect(carrierMatchesSearch(rios, "RÍOS")).toBe(true);
    expect(carrierMatchesSearch(rios, "transportes ltda")).toBe(true);
  });

  it("cada palabra tiene que aparecer, en cualquier orden", () => {
    expect(carrierMatchesSearch(rios, "ltda transportes")).toBe(true);
    expect(carrierMatchesSearch(rios, "transportes norte")).toBe(false);
  });

  it("calza por el alias de un vehículo", () => {
    expect(carrierMatchesSearch(rios, "tolva")).toBe(true);
    expect(carrierMatchesSearch(norte, "tolva")).toBe(false);
  });

  it("calza por la patente de un vehículo, con guiones o sin ellos", () => {
    expect(carrierMatchesSearch(rios, "ABCD12")).toBe(true);
    expect(carrierMatchesSearch(rios, "ab-cd-12")).toBe(true);
    expect(carrierMatchesSearch(rios, "abcd")).toBe(true);
    expect(carrierMatchesSearch(norte, "ABCD12")).toBe(false);
  });

  it("calza por el titular de la cuenta y por su RUT sin puntos", () => {
    expect(carrierMatchesSearch(rios, "perez")).toBe(true);
    expect(carrierMatchesSearch(rios, "11.111.111-1")).toBe(true);
    expect(carrierMatchesSearch(rios, "111111")).toBe(true);
  });

  it("dos letras no alcanzan para buscar por patente", () => {
    expect(carrierMatchesSearch(rios, "ab")).toBe(false);
  });

  it("un transportista sin vehículos ni cuenta no rompe la búsqueda", () => {
    expect(carrierMatchesSearch({ alias: "Pepe" }, "pepe")).toBe(true);
    expect(carrierMatchesSearch({ alias: "Pepe" }, "ABCD12")).toBe(false);
  });
});

describe("filterCarriers", () => {
  it("devuelve los que calzan", () => {
    expect(filterCarriers([rios, norte], "norte").map((c) => c.id)).toEqual(["k2"]);
  });

  it("sin nada escrito devuelve la misma lista, sin copiarla", () => {
    const list = [rios, norte];
    expect(filterCarriers(list, "")).toBe(list);
  });

  it("sin lista no devuelve nada", () => {
    expect(filterCarriers(undefined, "rios")).toEqual([]);
  });
});
