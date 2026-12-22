import { describe, it, expect } from "vitest";
import { DATA_COLUMNS, dataRow, maritalFor, nationalityFor, principalGaps, slashDate, workerGaps } from "./hiringDataSheet";

describe("slashDate", () => {
  it("pasa la fecha a dd/mm/aaaa", () => {
    expect(slashDate("2026-03-05")).toBe("05/03/2026");
    expect(slashDate("")).toBe("");
    expect(slashDate(undefined)).toBe("");
  });
});

describe("nationalityFor", () => {
  it("a un hombre le dice la nacionalidad en masculino", () => {
    expect(nationalityFor("Chilena", "male")).toBe("Chileno");
    expect(nationalityFor("Venezolana", "male")).toBe("Venezolano");
    expect(nationalityFor("Francesa", "male")).toBe("Francés");
    expect(nationalityFor("dominicana", "male")).toBe("dominicano");
  });
  it("deja igual las invariables, a una mujer y sin sexo", () => {
    expect(nationalityFor("Estadounidense", "male")).toBe("Estadounidense");
    expect(nationalityFor("Belga", "male")).toBe("Belga");
    expect(nationalityFor("Chilena", "female")).toBe("Chilena");
    expect(nationalityFor("Chilena", "")).toBe("Chilena");
    expect(nationalityFor("", "male")).toBe("");
  });
});

describe("maritalFor", () => {
  it("dice el estado civil según el sexo", () => {
    expect(maritalFor("single", "male")).toBe("Soltero");
    expect(maritalFor("single", "female")).toBe("Soltera");
    expect(maritalFor("married", "")).toBe("Casado(a)");
    expect(maritalFor("civilUnion", "female")).toBe("Conviviente civil");
    expect(maritalFor("", "male")).toBe("");
  });
});

describe("dataRow", () => {
  it("arma la fila con las 20 columnas de la planilla", () => {
    const row = dataRow({
      worker: {
        id: "12345678-5",
        rut: "12345678-5",
        name: "Pedro Prueba",
        sex: "male",
        nationality: "Peruana",
        birthDate: "1988-11-02",
        maritalStatus: "married",
        address: "Pasaje Uno 123",
        commune: "Rancagua",
        email: "",
        phone: "+56 9 1111 2222",
        pensionFund: "Modelo",
        healthInsurance: "Fonasa",
      },
      hiring: { signDate: "2027-01-03", startDate: "2027-01-05", endDate: "", jobTitle: "Cosechero de cerezas", workType: "Temporada" },
      principal: { name: "Fundo Prueba SpA", rut: "76123456-0", address: "Camino Largo km 3", commune: "Mostazal" },
    });
    expect(Object.keys(row)).toEqual(DATA_COLUMNS);
    expect(row).toEqual({
      NOMBRE: "Pedro Prueba",
      RUT: "12.345.678-5",
      NACIONALIDAD: "Peruano",
      FECHAINICIO: "03/01/2027",
      FECHANAC: "02/11/1988",
      ESTADOCIVIL: "Casado",
      DIRECCION: "Pasaje Uno 123",
      COMUNA: "Rancagua",
      EMAILT: "",
      FONO: "+56 9 1111 2222",
      AFP: "Modelo",
      PREVISION: "Fonasa",
      LABOR: "Cosechero de cerezas",
      FECHAT: "",
      EMPRESA: "Fundo Prueba SpA",
      RUTE: "76.123.456-0",
      DIRECCIONE: "Camino Largo km 3",
      COMUNAE: "Mostazal",
      FECHAE: "05/01/2027",
      TIPODETRABAJO: "Temporada",
    });
  });
});

describe("workerGaps y principalGaps", () => {
  it("dice lo que falta para el contrato, sin pedir el correo", () => {
    expect(workerGaps({ sex: "male", nationality: "Chilena", address: "x", commune: "y", phone: "1", pensionFund: "Modelo", healthInsurance: "Fonasa" })).toEqual([
      "fecha de nacimiento",
      "estado civil",
    ]);
    expect(principalGaps({ rut: "76123456-0", address: "", commune: "Mostazal" })).toEqual(["dirección"]);
  });
});
