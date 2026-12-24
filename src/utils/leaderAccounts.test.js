import { describe, it, expect } from "vitest";
import {
  accountKeyOf,
  accountSharersOf,
  isLeaderAccount,
  leaderAccountOf,
  leaderPaymentFields,
  leaderWorkerOf,
  ownAccountChanged,
  sharerPayment,
} from "./leaderAccounts";

// Datos inventados.
const LEADER = {
  id: "11111111-1",
  rut: "11111111-1",
  name: "JUAN PEREZ SOTO",
  leadsGroup: "juan perez",
  bankDetails: ["11111111-1", "00-123-456", 0, "001"],
};
const MEMBER_ON_LEADER = { id: "22222222-2", rut: "22222222-2", name: "Ana Rojas", groupLeader: ["JUAN PEREZ"], bankDetails: ["11111111-1", "123456", 0, "001"], paymentName: "Juan Perez Soto" };
const MEMBER_OWN = { id: "33333333-3", rut: "33333333-3", name: "Luis Vera", groupLeader: ["JUAN PEREZ"], bankDetails: ["33333333-3", "33333333", 3, "012"] };
const MERGED = { id: "44444444-4", rut: "44444444-4", name: "Ana Rojas", mergedInto: "22222222-2", bankDetails: ["11111111-1", "123456", 0, "001"] };
const WORKERS = [LEADER, MEMBER_ON_LEADER, MEMBER_OWN, MERGED];

describe("accountKeyOf", () => {
  it("compara el RUT de pago, el banco y el número limpio, sin el tipo", () => {
    expect(accountKeyOf(["11.111.111-1", "00-123-456", 0, "001"])).toBe(accountKeyOf(["11111111-1", "123456", 1, "001"]));
    expect(accountKeyOf(["11111111-1", "123456", 0, "001"])).not.toBe(accountKeyOf(["11111111-1", "123456", 0, "037"]));
  });

  it("en efectivo o sin número no hay cuenta", () => {
    expect(accountKeyOf(["11111111-1", "11111111", 3, "EFE"])).toBeNull();
    expect(accountKeyOf(["11111111-1", "", 0, "001"])).toBeNull();
    expect(accountKeyOf(undefined)).toBeNull();
  });
});

describe("leaderWorkerOf", () => {
  it("la ficha que lidera el grupo, sin distinguir mayúsculas", () => {
    expect(leaderWorkerOf(WORKERS, "JUAN PEREZ")?.id).toBe(LEADER.id);
  });

  it("sin contar la propia ficha, y sin grupo no hay líder", () => {
    expect(leaderWorkerOf(WORKERS, "JUAN PEREZ", LEADER.id)).toBeNull();
    expect(leaderWorkerOf(WORKERS, "")).toBeNull();
    expect(leaderWorkerOf(WORKERS, "CHILENOS")).toBeNull();
  });

  it("una ficha unida a otra no lidera", () => {
    expect(leaderWorkerOf([{ ...LEADER, mergedInto: "x" }], "JUAN PEREZ")).toBeNull();
  });
});

describe("leaderAccountOf y leaderPaymentFields", () => {
  it("copia la cuenta del líder con él como titular", () => {
    const account = leaderAccountOf(LEADER);
    expect(account).toEqual({ name: "Juan Perez Soto", group: "JUAN PEREZ", bankDetails: ["11111111-1", "123456", 0, "001"], holder: "Juan Perez Soto" });
    expect(leaderPaymentFields(account, "33333333-3")).toEqual({
      bd_paymentRut: "11111111-1",
      paymentName: "Juan Perez Soto",
      bd_accountNumber: "123456",
      bd_accountType: 0,
      bd_bankCode: "001",
    });
  });

  it("si el líder cobra en la cuenta de otra persona, el titular es ella", () => {
    const leader = { ...LEADER, bankDetails: ["55555555-5", "987", 1, "037"], paymentName: "maria soto" };
    expect(leaderAccountOf(leader).holder).toBe("Maria Soto");
  });

  it("quien es dueño de la cuenta queda sin titular", () => {
    expect(leaderPaymentFields(leaderAccountOf(LEADER), "11111111-1").paymentName).toBe("");
  });

  it("en efectivo o sin cuenta no hay nada que copiar", () => {
    expect(leaderAccountOf({ ...LEADER, bankDetails: ["11111111-1", "11111111", 3, "EFE"] })).toBeNull();
    expect(leaderAccountOf({ ...LEADER, bankDetails: ["11111111-1", "", 0, "001"] })).toBeNull();
    expect(leaderAccountOf(null)).toBeNull();
  });
});

describe("isLeaderAccount", () => {
  const account = leaderAccountOf(LEADER);
  it("reconoce la cuenta ya puesta", () => {
    expect(isLeaderAccount({ bd_paymentRut: "11111111-1", bd_accountNumber: "123456", bd_accountType: 0, bd_bankCode: "001" }, account)).toBe(true);
    expect(isLeaderAccount({ bd_paymentRut: "33333333-3", bd_accountNumber: "33333333", bd_accountType: 3, bd_bankCode: "012" }, account)).toBe(false);
  });

  it("una Cuenta RUT se compara con el RUT como número", () => {
    const rutAccount = leaderAccountOf({ ...LEADER, bankDetails: ["11111111-1", "11111111", 3, "012"] });
    expect(isLeaderAccount({ bd_paymentRut: "11111111-1", bd_accountNumber: "", bd_accountType: 3, bd_bankCode: "012" }, rutAccount)).toBe(true);
  });
});

describe("ownAccountChanged", () => {
  it("cambia la cuenta propia por otra o por efectivo", () => {
    expect(ownAccountChanged(LEADER, LEADER.bankDetails, ["11111111-1", "999", 0, "037"])).toBe(true);
    expect(ownAccountChanged(LEADER, LEADER.bankDetails, ["11111111-1", "11111111", 3, "EFE"])).toBe(true);
  });

  it("la misma cuenta, escrita distinto, no es un cambio", () => {
    expect(ownAccountChanged(LEADER, LEADER.bankDetails, ["11111111-1", "123456", 1, "001"])).toBe(false);
  });

  it("una cuenta que no era suya no cuenta", () => {
    expect(ownAccountChanged(MEMBER_ON_LEADER, MEMBER_ON_LEADER.bankDetails, ["22222222-2", "22222222", 3, "012"])).toBe(false);
  });

  it("vale con un RUT anterior de la ficha, y desde efectivo no hay cuenta que cambiar", () => {
    const moved = { ...LEADER, rut: "66666666-6", rutHistory: ["11111111-1"] };
    expect(ownAccountChanged(moved, LEADER.bankDetails, ["66666666-6", "66666666", 3, "012"])).toBe(true);
    expect(ownAccountChanged(LEADER, ["11111111-1", "11111111", 3, "EFE"], LEADER.bankDetails)).toBe(false);
  });
});

describe("accountSharersOf", () => {
  it("las otras fichas que cobran en la cuenta, sin las unidas a otra", () => {
    expect(accountSharersOf(WORKERS, LEADER, LEADER.bankDetails).map((w) => w.id)).toEqual([MEMBER_ON_LEADER.id]);
  });

  it("del mismo grupo, quien cobra en su propia cuenta no aparece", () => {
    expect(accountSharersOf(WORKERS, LEADER, LEADER.bankDetails).some((w) => w.id === MEMBER_OWN.id)).toBe(false);
  });

  it("en efectivo nadie comparte la cuenta", () => {
    expect(accountSharersOf(WORKERS, LEADER, ["11111111-1", "11111111", 3, "EFE"])).toEqual([]);
  });
});

describe("sharerPayment", () => {
  it("la cuenta nueva, con el dueño como titular", () => {
    expect(sharerPayment(MEMBER_ON_LEADER, { owner: LEADER, bankDetails: ["11111111-1", "999", 1, "037"], paymentName: "" })).toEqual({
      bankDetails: ["11111111-1", "999", 1, "037"],
      paymentName: "Juan Perez Soto",
    });
  });

  it("si la cuenta nueva es de otra persona, el titular es ella", () => {
    const pay = sharerPayment(MEMBER_ON_LEADER, { owner: LEADER, bankDetails: ["55555555-5", "987", 1, "037"], paymentName: "maria soto" });
    expect(pay.paymentName).toBe("Maria Soto");
  });

  it("quien es dueño de la cuenta nueva queda sin titular", () => {
    const pay = sharerPayment(MEMBER_ON_LEADER, { owner: LEADER, bankDetails: ["22222222-2", "222", 1, "037"], paymentName: "ana rojas" });
    expect(pay.paymentName).toBe("");
  });
});
