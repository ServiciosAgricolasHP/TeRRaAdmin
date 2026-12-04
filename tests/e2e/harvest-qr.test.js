import { describe, it, expect } from "vitest";
import { updateDoc, doc } from "firebase/firestore";
import { db } from "../../src/firebase";
import { mirrorWeightToWorkdays, syncPrefixRange } from "../../src/services/harvestSyncService";
import { ANA, CICLO, LABOR, all, set, seedCycle, seedWorker } from "./helpers/seed";

// Pesajes QR: el pesaje editado a mano llega a la jornada solo si el ciclo
// está abierto, y la sincronización por rango salta los pesajes eliminados en
// la app de escaneo y borra las jornadas que quedaron sin pesajes. Datos
// inventados.

describe("Pesajes QR", () => {
  it("un pesaje editado no cambia las jornadas de un ciclo cerrado", async () => {
    await seedWorker(ANA);
    await seedCycle();
    await updateDoc(doc(db, "cycles", CICLO), { status: "closed" });
    const prefixes = [{ id: "AB", cycleId: CICLO, laborId: LABOR }];
    await set("harvestWeights", "w1", { prefix: "AB", rut: ANA.id, dateKey: "2026-03-02", amount: 7, weightProcess: 1, weightType: 1 });

    const res = await mirrorWeightToWorkdays(prefixes, [{ prefixId: "AB", rut: ANA.id, dateKey: "2026-03-02", x: 1, y: 1 }]);

    expect(res).toMatchObject({ closed: ["AB"], written: 0 });
    expect(await all("workdays")).toEqual([]);
  });

  it("con el ciclo abierto, el pesaje llega a su jornada", async () => {
    await seedWorker(ANA);
    await seedCycle();
    const prefixes = [{ id: "AB", cycleId: CICLO, laborId: LABOR }];
    await set("harvestWeights", "w1", { prefix: "AB", rut: ANA.id, dateKey: "2026-03-02", amount: 7, weightProcess: 1, weightType: 1 });

    const res = await mirrorWeightToWorkdays(prefixes, [{ prefixId: "AB", rut: ANA.id, dateKey: "2026-03-02", x: 1, y: 1 }]);

    expect(res).toMatchObject({ closed: [], written: 1 });
    expect((await all("workdays")).map((w) => w.qty)).toEqual([7]);
  });
});
describe("Sincronizar un rango", () => {
  const prefix = { id: "AB", cycleId: CICLO, laborId: LABOR, active: true };
  const range = { prefix, dateFrom: "2026-03-01", dateTo: "2026-03-05" };
  const seedRange = async () => {
    await seedWorker(ANA);
    await seedCycle();
    await set("qrPrefixes", "AB", { cycleId: CICLO, laborId: LABOR, active: true });
    await set("harvestWeights", "w1", { prefix: "AB", rut: ANA.id, dateKey: "2026-03-02", amount: 7, weightProcess: 1, weightType: 1 });
    await set("harvestWeights", "w2", { prefix: "AB", rut: ANA.id, dateKey: "2026-03-03", amount: 4, weightProcess: 1, weightType: 1 });
  };

  it("salta los pesajes eliminados y borra las jornadas que quedaron sin pesajes", async () => {
    await seedRange();
    expect(await syncPrefixRange(range)).toMatchObject({ written: 2, removed: 0 });

    // w1 se elimina en el escáner y w2 cambia de envase.
    await updateDoc(doc(db, "harvestWeights", "w1"), { voidedAt: new Date(), voidedBy: "uid-supervisora" });
    await updateDoc(doc(db, "harvestWeights", "w2"), { weightType: 2 });

    expect(await syncPrefixRange(range)).toMatchObject({ written: 1, removed: 2, blocked: [] });
    expect((await all("workdays")).map((w) => [w.date, w.containerY, w.qty])).toEqual([["2026-03-03", 2, 4]]);
    expect(await all("workdayDeletions")).toHaveLength(2);
  });

  it("una jornada liquidada que quedó sin pesajes no se borra y se avisa", async () => {
    await seedRange();
    await syncPrefixRange(range);
    const paid = (await all("workdays")).find((w) => w.date === "2026-03-02");
    await updateDoc(doc(db, "workdays", paid.id), { payrollId: "nomina-1" });

    await updateDoc(doc(db, "harvestWeights", "w1"), { voidedAt: new Date() });
    const res = await syncPrefixRange(range);

    expect(res).toMatchObject({ removed: 0, blocked: [`${ANA.id} · 2026-03-02`] });
    expect((await all("workdays")).map((w) => w.date).sort()).toEqual(["2026-03-02", "2026-03-03"]);
  });
});
