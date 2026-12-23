import { describe, it, expect } from "vitest";
import {
  createHiring,
  createOnboardingLink,
  listHirings,
  removeHiring,
  removeOnboardingForm,
  removeOnboardingLink,
} from "../../src/services/hiringsService";
import { all, get, set } from "./helpers/seed";

// Eliminar en las fichas de ingreso: una ficha (su cupo vuelve al link), un
// link sin fichas y una contratación entera. Las fichas van sin fotos: este
// emulador no tiene Storage. Datos inventados.

const HIRING = { employerId: "e1", principalId: "p1", signDate: "2027-01-03", startDate: "2027-01-05", endDate: "", jobTitle: "Cosechero", workType: "Temporada", expectedCount: 2, notes: "" };

const formOf = (hiringId, linkId, extra) => ({
  linkId,
  hiringId,
  status: "pending",
  rut: "22222222-2",
  name: "Daniela Nueva Prueba",
  address: "Pasaje Uno 123",
  bankDetails: ["22222222-2", "22222222", 3, "012"],
  idPhotos: {},
  ...extra,
});

// Una contratación con dos links: uno con dos fichas (su cupo usado) y otro sin.
async function seed() {
  const hiring = await createHiring(HIRING);
  const used = await createOnboardingLink({ hiringId: hiring.id, supervisorName: "Supervisora Uno", maxUses: 4, expiresOn: "2027-01-12" });
  const empty = await createOnboardingLink({ hiringId: hiring.id, supervisorName: "Supervisor Dos", maxUses: 3, expiresOn: "2027-01-12" });
  await set("onboardingLinks", used.id, { ...(await get("onboardingLinks", used.id)), usedCount: 2 });
  await set("onboardingForms", "fUno", formOf(hiring.id, used.id));
  await set("onboardingForms", "fDos", formOf(hiring.id, used.id, { rut: "33333333-3", name: "Marta Prueba Tres", status: "rejected" }));
  const links = { used: { ...used, usedCount: 2 }, empty };
  return { hiring: { ...HIRING, id: hiring.id, status: "open" }, links };
}

describe("eliminar en las fichas de ingreso", () => {
  it("una ficha se va y su cupo vuelve al link, con un registro sin sus datos", async () => {
    const { hiring, links } = await seed();
    const form = { id: "fUno", ...(await get("onboardingForms", "fUno")) };
    await removeOnboardingForm(form, links.used);

    expect(await get("onboardingForms", "fUno")).toBeNull();
    expect((await get("onboardingLinks", links.used.id)).usedCount).toBe(1);
    const log = (await all("logs")).find((l) => l.entity === "onboardingForm" && l.action === "delete");
    expect(log).toMatchObject({ entityId: "fUno", before: null, meta: { hiringId: hiring.id, linkId: links.used.id, status: "pending", name: "Daniela Nueva Prueba", workerRut: "22222222-2" } });
    expect(JSON.stringify(log)).not.toContain("Pasaje Uno");
  });

  it("un link que recibió fichas no se elimina; uno sin fichas sí", async () => {
    const { links } = await seed();
    await expect(removeOnboardingLink(links.used.id)).rejects.toThrow(/se puede revocar, no eliminar/);
    expect(await get("onboardingLinks", links.used.id)).not.toBeNull();

    await removeOnboardingLink(links.empty.id);
    expect(await get("onboardingLinks", links.empty.id)).toBeNull();
  });

  it("al eliminar sus dos fichas, el link queda sin cupos usados y se puede eliminar", async () => {
    const { links } = await seed();
    for (const id of ["fUno", "fDos"]) {
      const link = { id: links.used.id, ...(await get("onboardingLinks", links.used.id)) };
      await removeOnboardingForm({ id, ...(await get("onboardingForms", id)) }, link);
    }
    expect((await get("onboardingLinks", links.used.id)).usedCount).toBe(0);
    await removeOnboardingLink(links.used.id);
    expect(await get("onboardingLinks", links.used.id)).toBeNull();
  });

  it("una contratación sin fichas aplicadas se va con sus links y sus fichas, en un solo registro", async () => {
    const { hiring, links } = await seed();
    await listHirings({ fresh: true });
    expect(await removeHiring(hiring)).toEqual({ links: 2, forms: 2 });

    expect(await get("hirings", hiring.id)).toBeNull();
    expect(await all("onboardingLinks")).toEqual([]);
    expect(await all("onboardingForms")).toEqual([]);
    expect(await listHirings()).toEqual([]);
    const logs = (await all("logs")).filter((l) => l.entity === "hiring" && l.action === "delete");
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ entityId: hiring.id, meta: { formIds: expect.arrayContaining(["fUno", "fDos"]), photos: 0 } });
    expect(logs[0].meta.linkIds.sort()).toEqual([links.used.id, links.empty.id].sort());
  });

  it("una contratación con una ficha aplicada no se elimina", async () => {
    const { hiring } = await seed();
    await set("onboardingForms", "fTres", formOf(hiring.id, "otro", { rut: "44444444-4", status: "applied" }));
    await expect(removeHiring(hiring)).rejects.toThrow(/fichas aplicadas/);
    expect(await get("hirings", hiring.id)).not.toBeNull();
    expect(await all("onboardingForms")).toHaveLength(3);
  });
});
