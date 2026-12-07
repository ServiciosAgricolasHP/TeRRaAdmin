import { describe, expect, it } from "vitest";
import { workerCardOf, workerCardText } from "./workerCard";

const ana = {
  id: "11111111-1",
  rut: "11111111-1",
  name: "Ana Pérez Soto",
  email: "ana@correo.test",
  address: "Calle Falsa 123",
  groupLeader: ["CHILENOS"],
  bankDetails: ["11111111-1", "11111111", 3, "012"],
  idQr: ["SE-101", " ", "SE-102"],
};

describe("ficha para compartir", () => {
  it("trae el nombre, el RUT, la cuenta y los QR, sin datos personales", () => {
    const card = workerCardOf(ana);
    expect(card).toEqual({
      name: "Ana Pérez Soto",
      rut: "11111111-1",
      account: { bank: "Banco del Estado de Chile", type: "Cuenta RUT", number: "11111111" },
      qrCodes: ["SE-101", "SE-102"],
    });
    expect(JSON.stringify(card)).not.toMatch(/Calle|correo|CHILENOS/);
  });

  it("usa el RUT vigente, no el de creación", () => {
    expect(workerCardOf({ ...ana, id: "22222222-2" }).rut).toBe("11111111-1");
    expect(workerCardOf({ id: "22222222-2", name: "Sin campo rut" }).rut).toBe("22222222-2");
  });

  it("lleva el titular solo si la cuenta es de otra persona", () => {
    const card = workerCardOf({ ...ana, bankDetails: ["33333333-3", "987654", 0, "001"], paymentName: "Rosa Mella" });
    expect(card.account).toEqual({
      bank: expect.any(String),
      type: "Cuenta Corriente",
      number: "987654",
      holderName: "Rosa Mella",
      holderRut: "33333333-3",
    });
  });

  it("sin cuenta: en efectivo, sin datos bancarios o sin número", () => {
    expect(workerCardOf({ ...ana, bankDetails: ["11111111-1", "11111111", 3, "EFE"] }).account).toBeNull();
    expect(workerCardOf({ ...ana, bankDetails: undefined }).account).toBeNull();
    expect(workerCardOf({ ...ana, bankDetails: ["11111111-1", " ", 0, "001"] }).account).toBeNull();
  });

  it("como texto, con los RUT sin puntos y solo lo que tiene", () => {
    const other = workerCardOf({ ...ana, bankDetails: ["33.333.333-3", "987654", 0, "001"], paymentName: "Rosa Mella" });
    expect(workerCardText(other)).toBe(
      [
        "Ana Pérez Soto",
        "RUT 11111111-1",
        "",
        `Banco: ${other.account.bank}`,
        "Tipo de cuenta: Cuenta Corriente",
        "N° de cuenta: 987654",
        "Titular: Rosa Mella",
        "RUT del titular: 33333333-3",
        "",
        "QR: SE-101, SE-102",
      ].join("\n"),
    );
    expect(workerCardText(workerCardOf({ id: "11111111-1", name: "Ana" }))).toBe("Ana\nRUT 11111111-1");
  });
});
