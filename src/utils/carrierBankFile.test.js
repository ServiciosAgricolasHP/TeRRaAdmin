import { describe, it, expect } from "vitest";
import { carrierBankItems } from "./carrierBankFile";
import { buildBchileRows } from "./bankFormats/pagoFacilBchile";

const BANK = {
  holderRut: "76987650-3",
  holderName: "Transportes Ríos Ltda.",
  bankCode: "037",
  accountType: 0,
  accountNumber: "61234509",
  email: "pagos@transportesrios.cl",
};

const payroll = {
  name: "Nómina de Diciembre",
  items: [
    { carrierId: "K1", carrierName: "Transportes Ríos Ltda.", method: "bank", bank: BANK, amount: 100_000 },
    { carrierId: "K2", carrierName: "Furgones del Norte", method: "cheque", cheque: {}, amount: 36_000 },
  ],
};

describe("carrierBankItems", () => {
  it("deja fuera las filas de cheque", () => {
    const items = carrierBankItems(payroll);
    expect(items).toHaveLength(1);
    expect(items[0].accountNumber).toBe("61234509");
  });

  it("el RUT de la persona y el de pago son el del titular de la cuenta", () => {
    const [item] = carrierBankItems(payroll);
    expect(item.rut).toBe("76987650-3");
    expect(item.paymentRut).toBe("76987650-3");
  });

  it("sin titular usa el nombre del transportista", () => {
    const sinTitular = { items: [{ carrierName: "Buses del Sur", method: "bank", bank: { ...BANK, holderName: "" }, amount: 1000 }] };
    expect(carrierBankItems(sinTitular)[0].name).toBe("Buses del Sur");
  });

  it("una nómina sin filas no se cae", () => {
    expect(carrierBankItems()).toEqual([]);
  });
});

describe("el archivo del banco de una nómina de transporte", () => {
  it("sale como un pago propio, sin la marca de cuenta de otra persona", () => {
    const [row] = buildBchileRows(carrierBankItems(payroll), { payrollName: payroll.name });
    expect(row[0]).toBe("769876503");
    expect(row[1]).toBe("Transportes Rios Ltda");
    expect(row[2]).toBe("61234509");
    expect(row[4]).toBe(100_000);
    expect(row[9]).toBe("Pago propio");
  });

  it("solo lleva las filas de transferencia", () => {
    expect(buildBchileRows(carrierBankItems(payroll), { payrollName: "x" })).toHaveLength(1);
  });
});
