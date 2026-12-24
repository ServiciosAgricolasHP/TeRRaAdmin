import { describe, it, expect } from "vitest";
import { pdfSafeText, pdfFileName } from "./pdfText";

describe("pdfSafeText", () => {
  it("deja las tildes, la ñ y los signos de Windows-1252", () => {
    expect(pdfSafeText("Nómina — Peña · 1.000 … “a” • €")).toBe("Nómina — Peña · 1.000 … “a” • €");
  });

  it("cambia el signo menos y las flechas por su equivalente", () => {
    expect(pdfSafeText("− $12.000")).toBe("- $12.000");
    expect(pdfSafeText("01/12 → 15/12")).toBe("01/12 – 15/12");
  });

  it("quita los emoji y los caracteres que la fuente no tiene", () => {
    expect(pdfSafeText("🏦 Banco 💵 Efectivo")).toBe("Banco Efectivo");
    expect(pdfSafeText("a\u0007b")).toBe("ab");
  });

  it("junta los espacios y conserva los saltos de línea", () => {
    expect(pdfSafeText("  Fundo   Norte\u00a0 \n\n  Poda:  $1.000  ")).toBe("Fundo Norte\nPoda: $1.000");
  });

  it("acepta null y números", () => {
    expect(pdfSafeText(null)).toBe("");
    expect(pdfSafeText(1500)).toBe("1500");
  });
});

describe("pdfFileName", () => {
  it("quita los caracteres que Windows no acepta en un nombre", () => {
    expect(pdfFileName('Nómina 1/2: "Cosecha"?')).toBe("Nómina 1 2 Cosecha");
  });

  it("no termina en punto ni en espacio", () => {
    expect(pdfFileName("Quincena dic. ")).toBe("Quincena dic");
  });

  it("usa el nombre por defecto si no queda nada", () => {
    expect(pdfFileName("")).toBe("Nomina");
    expect(pdfFileName("///", "Detalle")).toBe("Detalle");
  });
});
