import { describe, it, expect } from "vitest";
import { workdaysService } from "../../src/services";
import { tagWorkdaysWithPayroll, untagWorkdaysFromPayroll } from "../../src/services/payrollsService";
import { withoutPayrollMarks } from "../../src/utils/payrollMarks";
import { seedCycle, seedWorkday, get, ANA } from "./helpers/seed";

// La grilla guarda su copia de la jornada, la que cargó al abrirse, como lo
// hace `wdWrite.upsert` (`useCycleWriteGuard`).
async function gridSave(id, staleCopy, patch) {
  const { id: _omit, ...data } = staleCopy;
  await workdaysService.upsert(id, withoutPayrollMarks({ ...data, ...patch }));
}

describe("La grilla no toca las marcas de nómina de una jornada", () => {
  it("una copia de cuando estaba libre no la saca de la nómina", async () => {
    await seedCycle();
    const id = await seedWorkday({ rut: ANA.id, date: "2026-03-02", amount: 22000 });
    // Libre después de salir de otra nómina: la copia dice `payrollId: null`.
    await tagWorkdaysWithPayroll([id], "N0");
    await untagWorkdaysFromPayroll([id]);
    const stale = await get("workdays", id);
    expect(stale.payrollId).toBe(null);

    await tagWorkdaysWithPayroll([id], "N1");
    await gridSave(id, stale, { amount: 30000 });

    const wd = await get("workdays", id);
    expect(wd.payrollId).toBe("N1");
    expect(wd.payrollTaggedAt).toBeTruthy();
    expect(wd.amount).toBe(30000);
  });

  it("una copia de cuando estaba en una nómina no la vuelve a meter", async () => {
    await seedCycle();
    const id = await seedWorkday({ rut: ANA.id, date: "2026-03-02", amount: 22000 });
    await tagWorkdaysWithPayroll([id], "N1");
    const stale = await get("workdays", id);
    expect(stale.payrollId).toBe("N1");

    await untagWorkdaysFromPayroll([id]);
    await gridSave(id, stale, { amount: 30000 });

    const wd = await get("workdays", id);
    expect(wd.payrollId).toBe(null);
    expect(wd.amount).toBe(30000);
  });
});
