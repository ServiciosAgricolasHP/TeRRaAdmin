import { describe, it, expect } from "vitest";
import { unshout, toTitleName } from "./textCase";

describe("unshout", () => {
  it("pasa a oración un texto entero en mayúsculas", () => {
    expect(unshout("PAGO ATRASADO POR LLUVIA")).toBe("Pago atrasado por lluvia");
    expect(unshout("SE CORTÓ LA LUZ. LLEGÓ TARDE EL CAMIÓN")).toBe("Se cortó la luz. Llegó tarde el camión");
    expect(unshout("¿FALTA ALGO? NO")).toBe("¿Falta algo? No");
  });

  it("respeta un texto que ya tiene minúsculas", () => {
    expect(unshout("Pago de la OC 1234")).toBe("Pago de la OC 1234");
    expect(unshout("revisar con Juan")).toBe("revisar con Juan");
  });

  it("no toca textos sin letras suficientes", () => {
    expect(unshout("")).toBe("");
    expect(unshout("A")).toBe("A");
    expect(unshout("123-4")).toBe("123-4");
    expect(unshout(null)).toBe(null);
    expect(unshout(undefined)).toBe(undefined);
  });

  it("conserva espacios al inicio y la ñ y las tildes", () => {
    expect(unshout("  AÑO NUEVO")).toBe("  Año nuevo");
  });
});

describe("toTitleName", () => {
  it("pone mayúscula inicial a cada palabra y junta espacios", () => {
    expect(toTitleName("  QUINCENA   16-31   OCTUBRE ")).toBe("Quincena 16-31 Octubre");
    expect(toTitleName("cosecha arándanos")).toBe("Cosecha Arándanos");
  });

  it("deja los conectores en minúscula salvo al inicio", () => {
    expect(toTitleName("PODA Y AMARRE DE PARRONES")).toBe("Poda y Amarre de Parrones");
    expect(toTitleName("de la torre")).toBe("De la Torre");
  });

  it("los artículos van en minúscula solo después de de/del", () => {
    expect(toTitleName("FUNDO LOS ROBLES DE PAINE")).toBe("Fundo Los Robles de Paine");
    expect(toTitleName("quincena de la cosecha")).toBe("Quincena de la Cosecha");
    expect(toTitleName("camino del los andes")).toBe("Camino del los Andes");
  });

  it("capitaliza después de guion, apóstrofe, barra y paréntesis", () => {
    expect(toTitleName("san josé-norte (sector b)")).toBe("San José-Norte (Sector B)");
  });

  it("una palabra sin vocales es una sigla y va en mayúsculas", () => {
    expect(toTitleName("KWS")).toBe("KWS");
    expect(toTitleName("kws")).toBe("KWS");
    expect(toTitleName("FUNDO KWS NORTE")).toBe("Fundo KWS Norte");
    expect(toTitleName("servicios agrícolas hp spa")).toBe("Servicios Agrícolas HP Spa");
    expect(toTitleName("kws/norte")).toBe("KWS/Norte");
  });

  it("las abreviaturas sin vocales y las letras sueltas no son siglas", () => {
    expect(toTitleName("cosecha por kg")).toBe("Cosecha por Kg");
    expect(toTitleName("CAMINO KM 12")).toBe("Camino Km 12");
    expect(toTitleName("cosecha x bandeja")).toBe("Cosecha X Bandeja");
  });

  it("respeta una palabra en mayúsculas si el nombre tiene minúsculas", () => {
    expect(toTitleName("Ensayo INIA")).toBe("Ensayo INIA");
    expect(toTitleName("ensayo INIA-2")).toBe("Ensayo INIA-2");
    expect(toTitleName("Ensayo INIA 2026 de Paine")).toBe("Ensayo INIA 2026 de Paine");
    expect(toTitleName("ENSAYO INIA")).toBe("Ensayo Inia");
    expect(toTitleName("INIA")).toBe("Inia");
  });

  it("dos o más palabras seguidas en mayúsculas son texto gritado y pasan a título", () => {
    expect(toTitleName("SANTA ANGELA (Juan Pérez) ")).toBe("Santa Angela (Juan Pérez)");
    expect(toTitleName("Fundo SANTA-ANGELA")).toBe("Fundo Santa-Angela");
    expect(toTitleName("FUNDO 2 NORTE de Juan")).toBe("Fundo 2 Norte de Juan");
    expect(toTitleName("CAMPO KWS NORTE (Juan)")).toBe("Campo KWS Norte (Juan)");
    expect(toTitleName("Ensayo INIA Paine SAG")).toBe("Ensayo INIA Paine SAG");
  });

  it("los conectores en mayúsculas no se respetan", () => {
    expect(toTitleName("Poda Y Amarre DE Parrones")).toBe("Poda y Amarre de Parrones");
    expect(toTitleName("Quincena DE LA Cosecha")).toBe("Quincena de la Cosecha");
    expect(toTitleName("DE la Torre")).toBe("De la Torre");
  });

  it("vacío y null quedan igual", () => {
    expect(toTitleName("")).toBe("");
    expect(toTitleName("   ")).toBe("");
    expect(toTitleName(null)).toBe(null);
  });
});
describe("toTitleName en lugares y destinos de las vueltas", () => {
  it("las siglas quedan en mayúsculas y los conectores en minúscula", () => {
    expect(toTitleName("kws")).toBe("KWS");
    expect(toTitleName("campo kws")).toBe("Campo KWS");
    expect(toTitleName("fundo de los aromos")).toBe("Fundo de los Aromos");
    expect(toTitleName("LOS LAGOS")).toBe("Los Lagos");
  });

  it("separa con barra y guion como palabras", () => {
    expect(toTitleName("rengo/codegua")).toBe("Rengo/Codegua");
    expect(toTitleName("san-fernando")).toBe("San-Fernando");
  });
});
