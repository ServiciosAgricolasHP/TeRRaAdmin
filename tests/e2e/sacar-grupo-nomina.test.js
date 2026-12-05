import { describe, it, expect } from "vitest";
import { aggregateWorkerAmounts, payrollWorkdayIdsOf } from "../../src/utils/payroll";
import {
  payrollsService,
  tagWorkdaysWithPayroll,
  recalcPayrollAggregates,
  removeWorkersFromPayroll,
  removeWorkerFromPayroll,
  addCyclesToPayroll,
  setCashPaidRuts,
} from "../../src/services/payrollsService";
import { planPayrollRecalc } from "../../src/services/payrollRecalc";
import { applyAdvancesToPayroll, listPendingForWorkers } from "../../src/services/advancesService";
import { readSnapshot, saveSnapshot } from "../../src/services/payrollSnapshots";
import { snapshotWorkdayOf } from "../../src/utils/snapshotShapes";
import { allocateAdvances } from "../../src/utils/payrollItem";
import { groupRemovalOf } from "../../src/utils/payrollRemoval";
import { workdaysService } from "../../src/services";
import { ANA, BETO, CICLO, laborTypes, seedCycle, seedWorker, seedWorkday, seedAdvance, get, all } from "./helpers/seed";

// Sacar un grupo entero de una nómina pendiente ("✕ Sacar grupo"): salen todas
// sus personas en una sola pasada, con sus jornadas, anticipos y bonos de
// vuelta, quien ya cobró el efectivo se queda, y Recalcular no los vuelve a
// traer hasta que se suman con "+ Agregar persona".

const DANI = { id: "22222222-2", name: "Dani Otro Grupo", bankCode: "012" };

async function escenario() {
  await seedCycle();
  await seedWorker(ANA, { groupLeader: "GRUPO A" });
  await seedWorker(BETO, { groupLeader: "GRUPO A" });
  await seedWorker(DANI, { groupLeader: "GRUPO B" });
  await seedWorkday({ rut: ANA.id, date: "2026-03-02", amount: 60000 });
  await seedWorkday({ rut: ANA.id, date: "2026-03-03", amount: 40000 });
  await seedWorkday({ rut: BETO.id, date: "2026-03-02", amount: 50000 });
  await seedWorkday({ rut: DANI.id, date: "2026-03-02", amount: 30000 });
  await seedAdvance("ant-ana", { rut: ANA.id, amount: 20000 });
  await seedAdvance("bono-beto", { rut: BETO.id, amount: 10000, type: "bono" });
}

// La nómina como la deja "Generar": items con su reparto, jornadas
// etiquetadas, anticipos aplicados y el JSON.
async function generar() {
  const workdays = await workdaysService.list({ wheres: [["cycleId", "==", CICLO]] });
  const workers = new Map((await all("worker")).map((w) => [w.id, w]));
  const aggregates = aggregateWorkerAmounts(workdays, laborTypes());
  const pending = await listPendingForWorkers(aggregates.map((a) => a.rut));
  const items = aggregates.map((a) => {
    const mine = pending.filter((adv) => adv.workerRut === a.rut);
    const reparto = allocateAdvances({
      gross: a.total,
      anticipos: mine.filter((adv) => adv.type !== "bono"),
      bonos: mine.filter((adv) => adv.type === "bono"),
    });
    const apps = [...reparto.anticipoApplications, ...reparto.bonoApplications];
    const w = workers.get(a.rut);
    return {
      rut: a.rut,
      workerId: a.workerId,
      name: w.name,
      bankCode: w.bankDetails[3] || "",
      groupLeader: w.groupLeader[0],
      grossAmount: Math.round(a.total),
      advance: reparto.anticiposTotal,
      bonus: reparto.bonosTotal,
      amount: reparto.amount,
      byCycle: { [CICLO]: Math.round(a.total) },
      workdayIds: a.workdayIds,
      anticipoApplications: reparto.anticipoApplications,
      bonoApplications: reparto.bonoApplications,
      advanceApplications: apps,
      advanceIds: apps.map((x) => x.advanceId),
    };
  });
  const agg = recalcPayrollAggregates(items);
  const nomina = await payrollsService.create({
    name: "Nómina",
    status: "pending",
    cycleIds: [CICLO],
    cycleLabels: [CICLO],
    cycleDetails: [{ id: CICLO, label: CICLO, laborIds: null }],
    ...agg,
  });
  await tagWorkdaysWithPayroll(payrollWorkdayIdsOf(agg), nomina.id);
  await applyAdvancesToPayroll(items.flatMap((it) => it.advanceApplications), nomina.id);
  await saveSnapshot(nomina.id, {
    payroll: { id: nomina.id, total: agg.total },
    workers: items,
    workdays: workdays.map(snapshotWorkdayOf),
    advances: [],
    cycles: [],
  });
  return nomina.id;
}

const recalcular = async (id) =>
  planPayrollRecalc(await get("payrolls", id), {
    cycles: await all("cycles"),
    faenas: await all("faenas"),
    subfaenas: await all("subfaenas"),
    workers: await all("worker"),
  });

describe("sacar un grupo de la nómina", () => {
  it("salen todas sus personas en una pasada, con sus jornadas, anticipos y bonos de vuelta", async () => {
    await escenario();
    const id = await generar();
    const plan = groupRemovalOf((await get("payrolls", id)).items, "GRUPO A", []);
    expect(plan.remove.map((it) => it.rut).sort()).toEqual([ANA.id, BETO.id].sort());

    const leaving = await removeWorkersFromPayroll(id, plan.remove.map((it) => it.rut), { keepCashPaid: true });
    expect(leaving).toHaveLength(2);

    const nomina = await get("payrolls", id);
    expect(nomina.items.map((it) => it.rut)).toEqual([DANI.id]);
    expect(nomina.total).toBe(30000);
    expect(nomina.workerCount).toBe(1);
    expect(nomina.advanceIds).toEqual([]);
    expect(nomina.removedWorkerKeys.sort()).toEqual([ANA.id, BETO.id].sort());

    for (const rut of [ANA.id, BETO.id]) {
      const wds = await workdaysService.list({ wheres: [["workerRut", "==", rut]] });
      for (const wd of wds) expect(wd.payrollId).toBe(null);
    }
    for (const advId of ["ant-ana", "bono-beto"]) {
      const adv = await get("advances", advId);
      expect(adv.status).toBe("pending");
      expect(adv.amountPaid).toBe(0);
      expect((adv.payments || []).some((p) => p.payrollId === id)).toBe(false);
    }

    const snapshot = await readSnapshot(nomina);
    expect(snapshot.workers.map((w) => w.rut)).toEqual([DANI.id]);
    expect(snapshot.workdays.every((wd) => wd.workerRut === DANI.id)).toBe(true);
  });

  it("Recalcular no vuelve a traer a quienes se sacaron, y lo dice", async () => {
    await escenario();
    const id = await generar();
    await removeWorkersFromPayroll(id, [ANA.id, BETO.id]);

    const plan = await recalcular(id);
    expect(plan.newWorkers).toEqual([]);
    expect(plan.mergedItems.map((it) => it.rut)).toEqual([DANI.id]);
    expect(plan.keptOutWorkers.map((w) => w.name)).toEqual([ANA.name, BETO.name]);
  });

  it("sacar a una persona con su ✕ también la recuerda", async () => {
    await escenario();
    const id = await generar();
    await removeWorkerFromPayroll(id, ANA.id);
    expect((await get("payrolls", id)).removedWorkerKeys).toEqual([ANA.id]);
    expect((await recalcular(id)).newWorkers).toEqual([]);
  });

  it("quien ya cobró el efectivo se queda", async () => {
    await escenario();
    const id = await generar();
    await setCashPaidRuts(id, [BETO.id]);
    const leaving = await removeWorkersFromPayroll(id, [ANA.id, BETO.id], { keepCashPaid: true });
    expect(leaving.map((it) => it.rut)).toEqual([ANA.id]);
    const nomina = await get("payrolls", id);
    expect(nomina.items.map((it) => it.rut).sort()).toEqual([BETO.id, DANI.id].sort());
    expect((await get("advances", "bono-beto")).status).not.toBe("pending");
  });

  it("quien vuelve con \"+ Agregar persona\" deja de estar sacado", async () => {
    await escenario();
    const id = await generar();
    const [ana] = await removeWorkersFromPayroll(id, [ANA.id, BETO.id]);
    const nomina = await get("payrolls", id);
    await addCyclesToPayroll(id, { items: [...nomina.items, ana] });
    expect((await get("payrolls", id)).removedWorkerKeys).toEqual([BETO.id]);
  });
});
