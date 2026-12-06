import { describe, expect, it } from "vitest";
import { carrierNamesOf } from "./carrierNames";

describe("carrierNamesOf", () => {
  it("con alias y nombre, los dos", () => {
    expect(carrierNamesOf({ alias: "Ríos", name: "Transportes Ríos Ltda." })).toEqual({ alias: "Ríos", name: "Transportes Ríos Ltda." });
  });

  it("un transportista sin nombre no sale como eliminado", () => {
    expect(carrierNamesOf({ alias: "Ríos" })).toEqual({ alias: "Ríos", name: "" });
  });

  it("sin alias, el nombre va como alias", () => {
    expect(carrierNamesOf({ name: "Transportes Ríos Ltda." })).toEqual({ alias: "Transportes Ríos Ltda.", name: "" });
  });

  it("sin ficha, eliminado", () => {
    expect(carrierNamesOf(undefined)).toEqual({ alias: "—", name: "(transportista eliminado)" });
  });
});
