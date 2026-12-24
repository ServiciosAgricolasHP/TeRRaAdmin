import { describe, it, expect } from "vitest";
import {
  UNKNOWN_VALUE,
  applyItem,
  applyRows,
  bankText,
  correctionDraftOf,
  correctionsOf,
  defaultTakes,
  incomingOf,
  newWorkerOf,
  planApply,
  workerPatch,
} from "./onboardingApply";

// Datos inventados.
const FORM = {
  id: "f1",
  status: "pending",
  rut: "12345678-5",
  name: "CARLA INVENTADA PRUEBA",
  sex: "female",
  nationality: "Chilena",
  birthDate: "1990-03-05",
  maritalStatus: "single",
  address: "Pasaje Uno 123",
  commune: "Rancagua",
  phone: "+56 9 1111 2222",
  email: "carla@example.com",
  pensionFund: "Modelo",
  healthInsurance: UNKNOWN_VALUE,
  bankDetails: ["12345678-5", "1234567809", 1, "001"],
  paymentName: "",
};

const HIRING = { id: "h1", employerId: "e1", principalId: "p1", startDate: "2027-01-05", endDate: "2027-03-31" };

describe("incomingOf", () => {
  it("deja vacío lo que la persona no sabe y el nombre como nombre propio", () => {
    const v = incomingOf(FORM);
    expect(v.name).toBe("Carla Inventada Prueba");
    expect(v.healthInsurance).toBe("");
    expect(v.pensionFund).toBe("Modelo");
  });
});

describe("bankText", () => {
  it("dice la forma de pago en palabras", () => {
    expect(bankText(["1-9", "1", 3, "EFE"], "", "1-9")).toBe("💵 Efectivo");
    expect(bankText(["12345678-5", "12345678", 3, "012"], "", "12345678-5")).toBe("Banco del Estado de Chile · Cuenta RUT");
    expect(bankText(["11111111-1", "99887766", 0, "037"], "Pedro Prueba", "12345678-5")).toBe(
      "Banco Santander · Cuenta Corriente · N° 99887766 · de Pedro Prueba (11.111.111-1)",
    );
    expect(bankText(null, "", "1-9")).toBe("");
  });
});

describe("applyRows", () => {
  it("con un trabajador nuevo toma todo lo que trae", () => {
    const rows = applyRows(FORM, null);
    expect(rows.find((r) => r.key === "name")).toMatchObject({ incoming: "Carla Inventada Prueba", take: true, choosable: false });
    expect(rows.find((r) => r.key === "sex").incoming).toBe("Mujer");
    expect(rows.find((r) => r.key === "birthDate").incoming).toBe("05-03-1990");
    expect(rows.find((r) => r.key === "healthInsurance")).toMatchObject({ empty: true, take: false });
    expect(defaultTakes(rows)).not.toContain("healthInsurance");
  });

  it("con uno que existe toma lo distinto, pero no cambia el nombre ni borra nada", () => {
    const worker = {
      id: "12345678-5",
      rut: "12345678-5",
      name: "CARLA INVENTADA",
      sex: "",
      nationality: "chilena",
      address: "Calle Vieja 9",
      healthInsurance: "Fonasa",
      bankDetails: ["12345678-5", "12345678", 3, "012"],
      paymentName: "",
    };
    const rows = applyRows(FORM, worker);
    const row = (k) => rows.find((r) => r.key === k);
    expect(row("name")).toMatchObject({ current: "CARLA INVENTADA", choosable: true, take: false });
    expect(row("sex")).toMatchObject({ current: "", incoming: "Mujer", take: true });
    expect(row("nationality")).toMatchObject({ same: true, take: false, choosable: false });
    expect(row("address")).toMatchObject({ current: "Calle Vieja 9", incoming: "Pasaje Uno 123", take: true, choosable: true });
    expect(row("healthInsurance")).toMatchObject({ current: "Fonasa", empty: true, take: false, choosable: false });
    expect(row("bank")).toMatchObject({ current: "Banco del Estado de Chile · Cuenta RUT", take: true });
  });

  it("un nombre que solo cambia en mayúsculas o tildes es el mismo", () => {
    const rows = applyRows({ ...FORM, name: "Carla Inventada Prueba" }, { id: "x", name: "CARLA INVENTÁDA PRUEBA" });
    expect(rows.find((r) => r.key === "name")).toMatchObject({ same: true, take: false });
  });

  it("efectivo contra efectivo es la misma forma de pago", () => {
    const form = { ...FORM, bankDetails: ["12345678-5", "12345678", 3, "EFE"] };
    const rows = applyRows(form, { id: "12345678-5", bankDetails: ["12345678-5", "", 0, "EFE"] });
    expect(rows.find((r) => r.key === "bank")).toMatchObject({ same: true, take: false });
  });
});

describe("workerPatch y newWorkerOf", () => {
  it("escribe solo lo elegido, con la forma de pago entera, y nunca un campo vacío", () => {
    expect(workerPatch(FORM, ["address", "bank", "healthInsurance"])).toEqual({
      address: "Pasaje Uno 123",
      bankDetails: ["12345678-5", "1234567809", 1, "001"],
      paymentName: "",
    });
  });

  it("crea al trabajador sin líder ni QR y sin lo que no sabe", () => {
    expect(newWorkerOf(FORM)).toEqual({
      rut: "12345678-5",
      name: "Carla Inventada Prueba",
      email: "carla@example.com",
      groupLeader: [],
      idQr: [],
      bankDetails: ["12345678-5", "1234567809", 1, "001"],
      paymentName: "",
      address: "Pasaje Uno 123",
      commune: "Rancagua",
      phone: "+56 9 1111 2222",
      sex: "female",
      nationality: "Chilena",
      maritalStatus: "single",
      birthDate: "1990-03-05",
      pensionFund: "Modelo",
      healthInsurance: "",
    });
  });
});

describe("applyItem", () => {
  it("con un trabajador nuevo arma la ficha y el contrato de la contratación", () => {
    const item = applyItem({ form: FORM, worker: null, hiring: HIRING, employments: [] });
    expect(item.workerId).toBe("12345678-5");
    expect(item.newWorker.name).toBe("Carla Inventada Prueba");
    expect(item.patch).toBeNull();
    expect(item.employment).toMatchObject({
      workerId: "12345678-5",
      workerName: "Carla Inventada Prueba",
      type: "contract",
      employerId: "e1",
      principalId: "p1",
      startDate: "2027-01-05",
      endDate: "2027-03-31",
    });
    expect(item.employmentSkip).toBe("");
  });

  it("no crea el contrato si se cruza con otro período", () => {
    const worker = { id: "w1", rut: "12345678-5", name: "Carla" };
    const employments = [{ id: "e9", workerId: "w1", type: "contract", startDate: "2026-12-01", endDate: "" }];
    const item = applyItem({ form: FORM, worker, hiring: HIRING, employments });
    expect(item.employment).toBeNull();
    expect(item.employmentSkip).toMatch(/Se cruza/);
    expect(item.workerId).toBe("w1");
  });

  it("sin contrato, si se pide así", () => {
    const item = applyItem({ form: FORM, worker: null, hiring: HIRING, employments: [], withEmployment: false });
    expect(item.employment).toBeNull();
    expect(item.employmentSkip).toBe("");
  });

  it("escribe en el trabajador solo lo elegido", () => {
    const worker = { id: "w1", rut: "12345678-5", name: "Carla", address: "Calle Vieja 9" };
    const item = applyItem({ form: FORM, worker, takes: ["address"], hiring: HIRING, employments: [] });
    expect(item.patch).toEqual({ address: "Pasaje Uno 123" });
  });

  it("un trabajador nuevo parte con el líder elegido, o sin líder", () => {
    expect(applyItem({ form: FORM, worker: null, hiring: HIRING, employments: [], leader: "juan perez" }).newWorker.groupLeader).toEqual(["JUAN PEREZ"]);
    expect(applyItem({ form: FORM, worker: null, hiring: HIRING, employments: [] }).newWorker.groupLeader).toEqual([]);
  });

  it("a uno que existe, el líder elegido se suma a su historial si es otro", () => {
    const worker = { id: "w1", rut: "12345678-5", name: "Carla", address: "Pasaje Uno 123", groupLeader: ["ANA SOTO", "CHILENOS"] };
    expect(applyItem({ form: FORM, worker, takes: [], hiring: HIRING, employments: [], leader: "JUAN PEREZ" }).patch).toEqual({
      groupLeader: ["JUAN PEREZ", "ANA SOTO", "CHILENOS"],
    });
    expect(applyItem({ form: FORM, worker, takes: [], hiring: HIRING, employments: [], leader: "ana soto" }).patch).toEqual({});
    expect(applyItem({ form: FORM, worker, takes: [], hiring: HIRING, employments: [] }).patch).toEqual({});
  });
});

describe("planApply", () => {
  it("aplica las pendientes y deja afuera dos fichas con el mismo RUT", () => {
    const forms = [
      FORM,
      { ...FORM, id: "f2", rut: "11111111-1", name: "Pedro Prueba" },
      { ...FORM, id: "f3", rut: "11.111.111-1", name: "Pedro Prueba" },
      { ...FORM, id: "f4", rut: "22222222-2", status: "applied" },
    ];
    const { items, skipped } = planApply(forms, { hiring: HIRING, workerOf: () => null, employments: [] });
    expect(items.map((i) => i.formId)).toEqual(["f1"]);
    expect(skipped.map((s) => s.form.id)).toEqual(["f2", "f3"]);
  });

  it("busca a cada persona entre los trabajadores", () => {
    const known = { id: "12345678-5", rut: "12345678-5", name: "Carla" };
    const { items } = planApply([FORM], { hiring: HIRING, workerOf: (rut) => (rut === "12345678-5" ? known : null), employments: [] });
    expect(items[0].newWorker).toBeNull();
    expect(items[0].patch.sex).toBe("female");
  });
});

describe("correcciones de la oficina", () => {
  const WORKER = { id: "12345678-5", rut: "12345678-5", name: "Carla Inventada Prueba", address: "Otra Calle 9", bankDetails: ["12345678-5", "1234567809", 1, "001"] };

  it("el formulario de corrección parte de lo que escribió la persona", () => {
    const draft = correctionDraftOf(FORM);
    expect(draft).toMatchObject({
      rut: "12345678-5",
      name: "Carla Inventada Prueba",
      address: "Pasaje Uno 123",
      healthInsurance: "",
      bd_paymentRut: "12345678-5",
      bd_accountNumber: "1234567809",
      bd_accountType: 1,
      bd_bankCode: "001",
    });
    expect(correctionsOf(FORM, draft)).toEqual({ corrections: {}, error: "" });
  });

  it("guarda solo lo que cambió, y una tilde también cuenta", () => {
    const draft = { ...correctionDraftOf(FORM), name: "carla inventada prüeba", commune: " Rancagua ", phone: "+56 9 1111 3333" };
    expect(correctionsOf(FORM, draft)).toEqual({
      corrections: { name: "Carla Inventada Prüeba", phone: "+56 9 1111 3333" },
      error: "",
    });
  });

  it("corrige la forma de pago con las reglas de la ficha del trabajador", () => {
    const draft = { ...correctionDraftOf(FORM), bd_accountNumber: "00-998-877" };
    expect(correctionsOf(FORM, draft).corrections).toEqual({
      bank: { bankDetails: ["12345678-5", "998877", 1, "001"], paymentName: "" },
    });
    expect(correctionsOf(FORM, { ...draft, bd_accountNumber: "--" }).error).toBe("Número de cuenta requerido");
  });

  it("las filas muestran lo corregido, con lo que escribió la persona", () => {
    const rows = applyRows(FORM, null, { phone: "+56 9 1111 3333" });
    expect(rows.find((r) => r.key === "phone")).toMatchObject({
      incoming: "+56 9 1111 3333",
      original: "+56 9 1111 2222",
      corrected: true,
      take: true,
    });
    expect(rows.find((r) => r.key === "address").corrected).toBe(false);
  });

  it("un nombre corregido se toma aunque la ficha ya tenga uno", () => {
    expect(applyRows(FORM, WORKER).find((r) => r.key === "name").take).toBe(false);
    const fixed = applyRows(FORM, { ...WORKER, name: "Carla Inventada" }, { name: "Carla Inventada Pérez" });
    expect(fixed.find((r) => r.key === "name")).toMatchObject({ take: true, choosable: true });
  });

  it("aplicar escribe lo corregido y devuelve las correcciones para la ficha de ingreso", () => {
    const corrections = { address: "Pasaje Dos 45" };
    const created = applyItem({ form: FORM, worker: null, hiring: HIRING, employments: [], corrections });
    expect(created.newWorker.address).toBe("Pasaje Dos 45");
    expect(created.corrections).toEqual(corrections);
    const updated = applyItem({ form: FORM, worker: WORKER, hiring: HIRING, employments: [], corrections });
    expect(updated.patch.address).toBe("Pasaje Dos 45");
    expect(applyItem({ form: FORM, worker: WORKER, hiring: HIRING, employments: [], corrections: {} }).corrections).toBeNull();
  });
});
