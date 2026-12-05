import { describe, expect, it } from "vitest";
import {
  groupRemovalBlock,
  groupRemovalMessage,
  groupRemovalOf,
  isRemovedWorker,
  withoutReadmitted,
  withRemovedKeys,
  workerKeysOf,
} from "./payrollRemoval";

const item = (rut, { leader = "GRUPO NORTE", bankCode = "012", amount = 10000, workerId = rut } = {}) => ({
  rut,
  workerId,
  groupLeader: leader,
  bankCode,
  amount,
});

describe("personas sacadas de la nómina", () => {
  it("recuerda a cada una por su ficha y su RUT, sin repetir", () => {
    expect(workerKeysOf({ rut: "1-9", workerId: "w1" })).toEqual(["w1", "1-9"]);
    expect(workerKeysOf({ rut: "1-9", workerId: "1-9" })).toEqual(["1-9"]);
    expect(withRemovedKeys(["w0"], [{ rut: "1-9", workerId: "w1" }, { rut: "2-7" }])).toEqual(["w0", "w1", "1-9", "2-7"]);
    expect(withRemovedKeys(undefined, [{ rut: "1-9" }, { rut: "1-9" }])).toEqual(["1-9"]);
  });

  it("reconoce a una sacada por la ficha o por el RUT", () => {
    expect(isRemovedWorker({ workerId: "w1", rut: "otro" }, ["w1"])).toBe(true);
    expect(isRemovedWorker({ workerId: "w9", rut: "1-9" }, new Set(["1-9"]))).toBe(true);
    expect(isRemovedWorker({ workerId: "w9", rut: "2-7" }, ["1-9"])).toBe(false);
    expect(isRemovedWorker({ rut: "1-9" }, undefined)).toBe(false);
  });

  it("quien vuelve a la nómina deja de estar sacado", () => {
    expect(withoutReadmitted(["w1", "1-9", "2-7"], [{ rut: "1-9", workerId: "w1" }])).toEqual(["2-7"]);
    expect(withoutReadmitted(["2-7"], [{ rut: "1-9" }])).toBeNull();
    expect(withoutReadmitted(undefined, [{ rut: "1-9" }])).toBeNull();
  });
});

describe("sacar un grupo", () => {
  const items = [
    item("1-9", { amount: 50000 }),
    item("2-7", { bankCode: "EFE", amount: 30000 }),
    item("3-5", { bankCode: "EFE", amount: 20000 }),
    item("4-3", { leader: "grupo norte ", amount: 15000 }),
    item("5-1", { leader: "GRUPO SUR", amount: 40000 }),
    item("6-K", { leader: "", amount: 5000 }),
  ];

  it("saca a todo el grupo, por transferencia y en efectivo, sin distinguir mayúsculas", () => {
    const plan = groupRemovalOf(items, "GRUPO NORTE", []);
    expect(plan.remove.map((it) => it.rut)).toEqual(["1-9", "2-7", "3-5", "4-3"]);
    expect(plan.bank).toEqual({ count: 2, total: 65000 });
    expect(plan.cash).toEqual({ count: 2, total: 50000 });
    expect(plan.total).toBe(115000);
    expect(plan.leavesEmpty).toBe(false);
    expect(groupRemovalBlock(plan)).toBeNull();
  });

  it("quien ya cobró el efectivo se queda", () => {
    const plan = groupRemovalOf(items, "GRUPO NORTE", ["2-7"]);
    expect(plan.remove.map((it) => it.rut)).toEqual(["1-9", "3-5", "4-3"]);
    expect(plan.keep.map((it) => it.rut)).toEqual(["2-7"]);
    expect(plan.cash).toEqual({ count: 1, total: 20000 });
  });

  it("el grupo sin líder también se saca", () => {
    expect(groupRemovalOf(items, "Sin líder", []).remove.map((it) => it.rut)).toEqual(["6-K"]);
  });

  it("no saca si todos cobraron, si el grupo ya no está o si es toda la nómina", () => {
    expect(groupRemovalBlock(groupRemovalOf(items, "GRUPO SUR", ["5-1"]))).toMatch(/ya cobró/);
    expect(groupRemovalBlock(groupRemovalOf(items, "GRUPO ESTE", []))).toMatch(/ya no está/);
    const solo = groupRemovalOf([item("1-9"), item("2-7", { bankCode: "EFE" })], "GRUPO NORTE", []);
    expect(solo.leavesEmpty).toBe(true);
    expect(groupRemovalBlock(solo)).toMatch(/elimina la nómina/);
  });

  it("la confirmación dice cuántas personas salen, por dónde cobraban y quién se queda", () => {
    const message = groupRemovalMessage(groupRemovalOf(items, "GRUPO NORTE", ["2-7"]));
    expect(message).toContain("¿Sacar el grupo GRUPO NORTE de esta nómina?");
    expect(message).toContain("3 personas: 2 por transferencia ($65.000) y 1 en efectivo ($20.000), en total $85.000.");
    expect(message).toContain("1 persona ya cobró su efectivo y se queda en la nómina.");
    const one = groupRemovalMessage(groupRemovalOf(items, "GRUPO SUR", []));
    expect(one).toContain("1 persona: 1 por transferencia ($40.000).");
    expect(one).not.toContain("cobró");
  });
});
