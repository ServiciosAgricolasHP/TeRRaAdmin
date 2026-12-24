import { describe, it, expect } from "vitest";
import { recalcPayrollAggregates, setItemsPayment } from "../../src/services/payrollsService";
import { assignPaymentAccounts, listWorkers } from "../../src/services/workersService";
import { ANA, CARO, set, get } from "./helpers/seed";

// Pasar a efectivo a alguien sin cuenta, desde la revisión de la nómina: la
// forma de pago queda en la ficha y en la nómina, y la plata pasa del total
// del banco al del efectivo.

const PAYROLL = "nomina-1";

const itemOf = (w, amount, extra = {}) => ({
  rut: w.id,
  workerId: w.id,
  name: w.name,
  paymentRut: w.id,
  accountNumber: "12345678",
  accountType: 3,
  bankCode: w.bankCode,
  grossAmount: amount,
  advance: 0,
  bonus: 0,
  amount,
  workdayIds: [],
  ...extra,
});

// Ana cobra por banco y Caro en la cuenta de Ana, sin número: es la que la
// revisión marca como "Sin cuenta".
async function seedPayroll(extra = {}) {
  await set("worker", ANA.id, { rut: ANA.id, name: ANA.name, bankDetails: [ANA.id, "12345678", 3, "012"] });
  await set("worker", CARO.id, { rut: CARO.id, name: CARO.name, bankDetails: [ANA.id, "", 3, ""], paymentName: "Ana Banco" });
  const items = [itemOf(ANA, 100000), itemOf(CARO, 50000, { paymentRut: ANA.id, paymentName: "Ana Banco", accountNumber: "" })];
  await set("payrolls", PAYROLL, { name: "Nómina", status: "pending", ...recalcPayrollAggregates(items), ...extra });
  await set("payrollSnapshots", PAYROLL, { payroll: { id: PAYROLL, total: 150000, bankTotal: 150000, cashTotal: 0 }, workers: items });
  return items;
}

// Lo que hace la pantalla: primero la ficha, después la nómina.
async function assignCash(worker) {
  await assignPaymentAccounts([{ worker, bankDetails: [worker.id, "12345670", 3, "EFE"] }]);
  await setItemsPayment(PAYROLL, [{ rut: worker.id, person: worker.id, bankDetails: [worker.id, "12345670", 3, "EFE"] }]);
}

describe("pasar a efectivo desde la revisión", () => {
  it("deja la ficha en efectivo sin titular y mueve la plata al total del efectivo", async () => {
    await seedPayroll();
    const caro = (await listWorkers()).find((w) => w.id === CARO.id);

    await assignCash(caro);

    const ficha = await get("worker", CARO.id);
    expect(ficha.bankDetails).toEqual([CARO.id, "12345670", 3, "EFE"]);
    expect(ficha.paymentName).toBe("");

    const p = await get("payrolls", PAYROLL);
    const item = p.items.find((it) => it.rut === CARO.id);
    expect(item.bankCode).toBe("EFE");
    expect(item.paymentRut).toBe(CARO.id);
    expect(item.paymentName).toBe("");
    expect(p.bankTotal).toBe(100000);
    expect(p.cashTotal).toBe(50000);
    expect(p.bankCount).toBe(1);
    expect(p.cashCount).toBe(1);
    expect(p.total).toBe(150000);

    const snap = await get("payrollSnapshots", PAYROLL);
    expect(snap.workers.find((it) => it.rut === CARO.id).bankCode).toBe("EFE");
    expect(snap.payroll.cashTotal).toBe(50000);
  });

  it("con las transferencias ya pagadas no se puede", async () => {
    await seedPayroll({ bankPaidAt: "2026-11-01T12:00:00.000Z" });
    const caro = (await listWorkers()).find((w) => w.id === CARO.id);

    await expect(assignCash(caro)).rejects.toThrow(/transferencias/);

    const p = await get("payrolls", PAYROLL);
    expect(p.items.find((it) => it.rut === CARO.id).bankCode).toBe("");
    expect(p.cashTotal).toBe(0);
  });

  it("asignar una cuenta bancaria no toca los totales", async () => {
    await seedPayroll({ bankPaidAt: "2026-11-01T12:00:00.000Z" });

    await setItemsPayment(PAYROLL, [{ rut: CARO.id, person: CARO.id, bankDetails: [CARO.id, "87654321", 0, "016"] }]);

    const p = await get("payrolls", PAYROLL);
    const item = p.items.find((it) => it.rut === CARO.id);
    expect([item.bankCode, item.accountNumber, item.accountType]).toEqual(["016", "87654321", 0]);
    expect(p.bankTotal).toBe(150000);
    expect(p.cashTotal).toBe(0);
  });
});
