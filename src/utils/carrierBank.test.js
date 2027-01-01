import { describe, expect, it } from "vitest";
import {
  carrierBankError,
  carrierBankForm,
  carrierBankText,
  carrierBankView,
  cleanCarrierBank,
  withCuentaRut,
} from "./carrierBank";

const form = (extra = {}) => ({
  ...carrierBankForm(null),
  holderRut: "12.345.678-5",
  holderName: "Juan Pérez",
  bankCode: "001",
  accountType: "0",
  accountNumber: "00-123 456",
  email: "Juan@Correo.cl",
  ...extra,
});

describe("datos bancarios del transportista", () => {
  it("el formulario parte vacío y lee lo guardado como texto", () => {
    expect(carrierBankForm(undefined)).toEqual({
      holderRut: "",
      holderName: "",
      bankCode: "",
      accountType: "",
      accountNumber: "",
      email: "",
    });
    expect(carrierBankForm({ accountType: 3, bankCode: "012" })).toMatchObject({ accountType: "3", bankCode: "012" });
  });

  it("sin ningún dato no hay error ni se guarda nada", () => {
    expect(carrierBankError(carrierBankForm(null))).toBeNull();
    expect(cleanCarrierBank(carrierBankForm(null))).toBeNull();
  });

  it("pide RUT válido, banco, tipo, número y un correo con forma de correo", () => {
    expect(carrierBankError(form())).toBeNull();
    expect(carrierBankError(form({ holderRut: "12345678-0" }))).toMatch(/RUT/);
    expect(carrierBankError(form({ bankCode: "" }))).toMatch(/banco/);
    expect(carrierBankError(form({ accountType: "" }))).toMatch(/tipo/);
    expect(carrierBankError(form({ accountNumber: "" }))).toMatch(/número/);
    expect(carrierBankError(form({ accountNumber: " - " }))).toMatch(/número/);
    expect(carrierBankError(form({ email: "juan@" }))).toMatch(/correo/);
  });

  it("guarda el RUT sin puntos, el número solo con sus dígitos y el correo en minúsculas", () => {
    expect(cleanCarrierBank(form())).toEqual({
      holderRut: "12345678-5",
      holderName: "Juan Pérez",
      bankCode: "001",
      accountType: 0,
      accountNumber: "123456",
      email: "juan@correo.cl",
    });
  });

  it("la Cuenta RUT usa el RUT sin dígito como número", () => {
    const rut = withCuentaRut(form({ accountNumber: "" }));
    expect(rut).toMatchObject({ bankCode: "012", accountType: "3", accountNumber: "12345678" });
    expect(carrierBankError({ ...rut, accountNumber: "" })).toBeNull();
    expect(cleanCarrierBank({ ...rut, accountNumber: "" }).accountNumber).toBe("12345678");
  });

  it("arma la línea de la tarjeta y el texto para transferir", () => {
    const bank = cleanCarrierBank(form());
    expect(carrierBankText(bank)).toBe(
      "Juan Pérez\nRUT 12.345.678-5\nBanco de Chile\nCuenta Corriente N° 123456\njuan@correo.cl",
    );
    expect(carrierBankText({ ...bank, holderName: "", email: "" }, "Transportes Soto")).toBe(
      "Transportes Soto\nRUT 12.345.678-5\nBanco de Chile\nCuenta Corriente N° 123456",
    );
    // Un número guardado con guiones sale limpio al copiarlo.
    const stored = { ...bank, accountNumber: "00-123-456" };
    expect(carrierBankText(stored)).toContain("Cuenta Corriente N° 123456");
    expect(carrierBankText(null)).toBe("");
  });

  it("la cuenta para mostrarla trae cada dato por su lado, ya formateado", () => {
    const bank = cleanCarrierBank(form());
    expect(carrierBankView(bank)).toEqual({
      holder: "Juan Pérez",
      rut: "12.345.678-5",
      bankName: "Banco de Chile",
      accountType: "Cuenta Corriente",
      accountNumber: "123456",
      email: "juan@correo.cl",
    });
  });

  it("sin titular muestra el nombre del transportista, y sin datos no muestra nada", () => {
    const bank = cleanCarrierBank(form({ holderName: "", email: "" }));
    expect(carrierBankView(bank, "Transportes Soto")).toMatchObject({ holder: "Transportes Soto", email: "" });
    expect(carrierBankView(bank)).toMatchObject({ holder: "" });
    expect(carrierBankView(null)).toBe(null);
  });
});
