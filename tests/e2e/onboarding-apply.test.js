import { describe, it, expect } from "vitest";
import {
  applyOnboardingForms,
  createHiring,
  createOnboardingLink,
  freshApplyContext,
  listHiringForms,
  listHiringLinks,
  listHirings,
  listPendingForms,
  rejectOnboardingForm,
  reopenOnboardingForm,
} from "../../src/services/hiringsService";
import { applyItem, correctionDraftOf, correctionsOf, planApply } from "../../src/utils/onboardingApply";
import { ANA, all, get, seedWorker, set } from "./helpers/seed";

// Una contratación con su link y las fichas como las deja la función
// `onboardingForm`, y "Aplicar a la ficha" como lo hace la pestaña: las listas
// al día, el plan y un lote por ficha. Datos inventados.

const HIRING = { employerId: "e1", principalId: "p1", signDate: "2027-01-03", startDate: "2027-01-05", endDate: "2027-03-31", jobTitle: "Cosechero", workType: "Temporada", expectedCount: 2, notes: "" };

const formOf = (id, hiringId, linkId, extra) => ({
  linkId,
  hiringId,
  status: "pending",
  rut: "22222222-2",
  name: "DANIELA NUEVA PRUEBA",
  sex: "female",
  nationality: "Venezolana",
  birthDate: "1995-07-10",
  maritalStatus: "single",
  address: "Pasaje Uno 123",
  commune: "Rancagua",
  phone: "+56 9 1111 2222",
  email: "",
  pensionFund: "No sabe",
  healthInsurance: "Fonasa",
  bankDetails: ["22222222-2", "22222222", 3, "012"],
  paymentName: "",
  idPhotos: { front: `onboardingForms/${id}/front`, back: `onboardingForms/${id}/back` },
  ...extra,
});

async function seed() {
  const hiring = await createHiring(HIRING);
  const link = await createOnboardingLink({ hiringId: hiring.id, supervisorName: "Supervisora Uno", maxUses: 4, expiresOn: "2027-01-12" });
  await seedWorker(ANA);
  await set("onboardingForms", "fNueva", formOf("fNueva", hiring.id, link.id));
  await set("onboardingForms", "fAna", formOf("fAna", hiring.id, link.id, { rut: ANA.id, name: "Ana Con Otro Nombre", address: "Calle Nueva 45", bankDetails: [ANA.id, "12345678", 3, "012"] }));
  return { hiring: { ...HIRING, id: hiring.id, status: "open" }, link };
}

describe("fichas de ingreso", () => {
  it("crea la contratación abierta y el link con su token como id", async () => {
    const { hiring, link } = await seed();
    expect(link.id).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(await get("onboardingLinks", link.id)).toMatchObject({ hiringId: hiring.id, supervisorName: "Supervisora Uno", maxUses: 4, usedCount: 0, revoked: false });
    expect((await listHirings({ fresh: true })).map((h) => [h.id, h.status])).toEqual([[hiring.id, "open"]]);
    expect((await listHiringLinks(hiring.id)).map((l) => l.id)).toEqual([link.id]);
    expect((await listHiringForms(hiring.id)).map((f) => f.id).sort()).toEqual(["fAna", "fNueva"]);
    expect(await listPendingForms()).toHaveLength(2);
  });

  it("aplica: crea a quien no tiene ficha y pone al día a quien sí, con un contrato cada uno", async () => {
    const { hiring } = await seed();
    const ctx = await freshApplyContext();
    const forms = await listHiringForms(hiring.id);
    const { items, skipped } = planApply(forms, { hiring, workerOf: ctx.workerOf, employments: ctx.employments });
    expect(skipped).toEqual([]);
    const done = await applyOnboardingForms(items);
    expect(done).toHaveLength(2);

    const nueva = await get("worker", "22222222-2");
    expect(nueva).toMatchObject({
      rut: "22222222-2",
      name: "Daniela Nueva Prueba",
      sex: "female",
      nationality: "Venezolana",
      pensionFund: "",
      healthInsurance: "Fonasa",
      groupLeader: [],
      idQr: [],
      bankDetails: ["22222222-2", "22222222", 3, "012"],
    });
    expect(nueva.updatedAt).toBeTruthy();

    const ana = await get("worker", ANA.id);
    expect(ana.name).toBe(ANA.name);
    expect(ana.address).toBe("Calle Nueva 45");
    expect(ana.groupLeader).toEqual(["GRUPO A"]);

    const employments = await all("employments");
    expect(employments.map((e) => [e.workerId, e.type, e.employerId, e.principalId, e.startDate, e.endDate]).sort()).toEqual(
      [
        ["22222222-2", "contract", "e1", "p1", "2027-01-05", "2027-03-31"],
        [ANA.id, "contract", "e1", "p1", "2027-01-05", "2027-03-31"],
      ].sort(),
    );

    const form = await get("onboardingForms", "fNueva");
    expect(form).toMatchObject({ status: "applied", workerId: "22222222-2" });
    expect(employments.map((e) => e.id)).toContain(form.employmentId);
    expect(await listPendingForms()).toEqual([]);

    const logs = (await all("logs")).filter((l) => l.action === "onboardingApply");
    expect(logs).toHaveLength(1);
    expect(logs[0].meta).toMatchObject({ count: 2, created: 1 });
  });

  it("no crea el contrato de quien ya tiene uno que se cruza", async () => {
    const { hiring } = await seed();
    await set("employments", "vigente", { workerId: ANA.id, type: "contract", employerId: "e2", startDate: "2026-12-01", endDate: "" });
    const ctx = await freshApplyContext();
    const forms = (await listHiringForms(hiring.id)).filter((f) => f.id === "fAna");
    const { items } = planApply(forms, { hiring, workerOf: ctx.workerOf, employments: ctx.employments });
    expect(items[0].employment).toBeNull();
    expect(items[0].employmentSkip).toMatch(/Se cruza/);
    await applyOnboardingForms(items);
    expect(await all("employments")).toHaveLength(1);
    expect(await get("onboardingForms", "fAna")).toMatchObject({ status: "applied", workerId: ANA.id, employmentId: null });
  });

  it("aplica una ficha corregida: el trabajador recibe lo corregido y la ficha guarda lo que escribió la persona", async () => {
    const { hiring } = await seed();
    const ctx = await freshApplyContext();
    const form = (await listHiringForms(hiring.id)).find((f) => f.id === "fNueva");
    const draft = { ...correctionDraftOf(form), name: "Daniela Nueva Pruebas", bd_accountType: 1, bd_accountNumber: "00-55-66", bd_bankCode: "037" };
    const { corrections, error } = correctionsOf(form, draft);
    expect(error).toBe("");
    const item = applyItem({ form, worker: null, hiring, employments: ctx.employments, corrections });
    await applyOnboardingForms([item]);

    expect(await get("worker", "22222222-2")).toMatchObject({ name: "Daniela Nueva Pruebas", bankDetails: ["22222222-2", "5566", 1, "037"] });
    const saved = await get("onboardingForms", "fNueva");
    expect(saved).toMatchObject({
      status: "applied",
      name: "DANIELA NUEVA PRUEBA",
      bankDetails: ["22222222-2", "22222222", 3, "012"],
      corrections: { name: "Daniela Nueva Pruebas", bank: { bankDetails: ["22222222-2", "5566", 1, "037"], paymentName: "" } },
    });
    const log = (await all("logs")).find((l) => l.action === "onboardingApply");
    expect(log.meta.correctedFormIds).toEqual(["fNueva"]);
  });

  it("rechaza y vuelve a revisar una ficha", async () => {
    await seed();
    await rejectOnboardingForm("fNueva", " RUT de otra persona ");
    expect(await get("onboardingForms", "fNueva")).toMatchObject({ status: "rejected", rejectReason: "RUT de otra persona" });
    await reopenOnboardingForm("fNueva");
    expect(await get("onboardingForms", "fNueva")).toMatchObject({ status: "pending", rejectReason: "", resolvedAt: null });
  });
});
