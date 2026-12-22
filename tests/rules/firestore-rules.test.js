// Tests de `firestore.rules` por tipo de cliente: cuenta con perfil, cuenta
// sin perfil o suspendida, sin sesión (escáner y apps de cosecha) y cola del
// backend. Las escrituras replican las de cada app.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  FieldPath,
  Timestamp,
  addDoc,
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";

// Proyecto `demo-`: solo existe en el emulador.
const PROJECT_ID = "demo-terra-rules";

let env;

const anon = () => env.unauthenticatedContext().firestore();
const as = (uid, token) => env.authenticatedContext(uid, token).firestore();
// Cuenta de Authentication sin perfil en `users`.
const stranger = () => as("stranger");

// El id de una planilla de asistencia: `{fecha}__{faenaId}__{uid}`.
const SHEET = "attendanceSheets/2026-12-07__f1__harv1";
const CLOSED_SHEET = "attendanceSheets/2026-12-06__f1__harv1";

// Asistencia con la forma que escribe la app de terreno.
function entry(extra = {}) {
  return {
    workerId: "22222222-2",
    rut: "22222222-2",
    name: "Beto",
    idType: "rut",
    idMethod: "companyQr",
    state: "present",
    deviceAt: Timestamp.fromDate(new Date("2026-12-07T10:00:00Z")),
    serverAt: serverTimestamp(),
    ...extra,
  };
}

// Pesaje con la forma que escribe el escáner.
function weight(extra = {}) {
  return {
    idQr: "HP-001",
    prefix: "HP",
    rut: "11111111-1",
    amount: 12.5,
    dateInsert: Timestamp.fromDate(new Date("2026-10-07T12:00:00Z")),
    dateKey: "2026-10-07",
    supervisor: "Juan",
    deviceId: "dev-1",
    weightType: 1,
    weightProcess: 2,
    paid: false,
    ...extra,
  };
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "users/admin1"), { role: "admin", email: "admin@terra.test" });
    await setDoc(doc(db, "users/upperAdmin"), { role: "ADMIN" });
    await setDoc(doc(db, "users/sup1"), { role: "user" });
    await setDoc(doc(db, "users/harv1"), { role: "harvest" });
    await setDoc(doc(db, "users/offUser"), { role: "user", disabled: true });
    await setDoc(doc(db, "users/offAdmin"), { role: "admin", disabled: true });
    await setDoc(doc(db, "worker/11111111-1"), {
      name: "Ana",
      rut: "11111111-1",
      idQr: ["HP-001"],
      groupLeader: ["Juan"],
      bankDetails: ["11111111-1", "123456", "CTA", "012"],
      email: "ana@terra.test",
    });
    await setDoc(doc(db, "worker/22222222-2"), { name: "Beto", idQr: [] });
    await setDoc(doc(db, "qrPrefixes/HP"), {
      cycleId: "c1",
      laborId: "l1",
      padron: { "HP-001": { rut: "11111111-1", name: "Ana" } },
    });
    await setDoc(doc(db, "harvestWeights/w1"), weight());
    await setDoc(doc(db, "payrolls/p1"), { total: 1000 });
    await setDoc(doc(db, "catalogs/qualities"), { entries: [] });
    await setDoc(doc(db, "groupLeader/g1"), { name: "Juan" });
    await setDoc(doc(db, "weights/2026-10-01"), { total: 1 });
    await setDoc(doc(db, "weights/2026-10-01/entry/e1"), { rut: "11111111-1" });
    await setDoc(doc(db, "logs/l1"), { uid: "admin1", action: "create" });
    await setDoc(doc(db, "functionJobs/j1"), { type: "ping", status: "done", requestedBy: "admin1" });
    await setDoc(doc(db, "commitmentNotifications/2026-10-16"), { status: "sent", count: 1 });
    await setDoc(doc(db, "harvestWorkers/11111111-1"), { name: "Ana", rut: "11111111-1", idQr: ["HP-001"] });
    await setDoc(doc(db, "attendanceCycles/c1"), { faenaId: "f1", faenaName: "Fundo Uno", cycleLabel: "Fundo Uno/Cuartel/Temporada", status: "open" });
    await setDoc(doc(db, "companies/emp1"), { rut: "77000000-0", razonSocial: "Servicios Inventados SpA", enabled: true });
    await setDoc(doc(db, SHEET), { date: "2026-12-07", faenaId: "f1", supervisorUid: "harv1", status: "open" });
    await setDoc(doc(db, `${SHEET}/entries/11111111-1`), { workerId: "11111111-1", state: "present", idMethod: "idCard" });
    await setDoc(doc(db, CLOSED_SHEET), { date: "2026-12-06", faenaId: "f1", supervisorUid: "harv1", status: "closed" });
    await setDoc(doc(db, "hirings/h1"), { employerId: "e1", principalId: "p1", startDate: "2026-12-28", status: "open" });
    await setDoc(doc(db, "onboardingLinks/tok1"), { hiringId: "h1", supervisorName: "Juan", maxUses: 12, usedCount: 1, revoked: false });
    await setDoc(doc(db, "onboardingForms/f1"), { linkId: "tok1", hiringId: "h1", rut: "33333333-3", name: "Carla", status: "pending" });
  });
});

describe("cuentas con perfil (TeRRa y Calendario)", () => {
  it("leen y escriben las colecciones de la app, sea cual sea el rol", async () => {
    const db = as("sup1");
    await assertSucceeds(getDoc(doc(db, "payrolls/p1")));
    await assertSucceeds(setDoc(doc(db, "payrolls/p2"), { total: 1 }));
    await assertSucceeds(updateDoc(doc(db, "worker/11111111-1"), { bankDetails: ["11111111-1", "999", "CTA", "012"] }));
    await assertSucceeds(deleteDoc(doc(db, "payrolls/p1")));
  });

  // Tamaño de lote que usa la app.
  it("un lote de 450 escrituras pasa", async () => {
    const db = as("sup1");
    const batch = writeBatch(db);
    for (let i = 0; i < 450; i++) batch.set(doc(db, `workdays/wd-${i}`), { amount: i });
    await assertSucceeds(batch.commit());
  });
});

describe("sin perfil no se entra", () => {
  it("sin sesión no se lee ni se escribe nada de la app", async () => {
    await assertFails(getDoc(doc(anon(), "payrolls/p1")));
    await assertFails(setDoc(doc(anon(), "payrolls/p2"), { total: 1 }));
    await assertFails(getDoc(doc(anon(), "users/admin1")));
    await assertFails(getDoc(doc(anon(), "logs/l1")));
  });

  it("una sesión sin perfil tampoco", async () => {
    await assertFails(getDoc(doc(stranger(), "payrolls/p1")));
    await assertFails(setDoc(doc(stranger(), "payrolls/p2"), { total: 1 }));
    await assertFails(updateDoc(doc(stranger(), "worker/11111111-1"), { bankDetails: [] }));
  });

  it("y no puede crearse un perfil propio", async () => {
    await assertFails(setDoc(doc(stranger(), "users/stranger"), { role: "admin" }));
    await assertFails(setDoc(doc(stranger(), "users/stranger"), { alias: "yo" }, { merge: true }));
  });
});

describe("cuentas suspendidas", () => {
  it("no leen ni escriben la app, pero sí leen su perfil", async () => {
    const db = as("offUser");
    await assertFails(getDoc(doc(db, "payrolls/p1")));
    await assertFails(setDoc(doc(db, "payrolls/p2"), { total: 1 }));
    await assertFails(addDoc(collection(db, "logs"), { uid: "offUser", action: "update" }));
    await assertSucceeds(getDoc(doc(db, "users/offUser")));
  });

  it("no se reactivan solas", async () => {
    await assertFails(updateDoc(doc(as("offUser"), "users/offUser"), { disabled: false }));
  });

  it("un admin suspendido no es admin", async () => {
    await assertFails(getDoc(doc(as("offAdmin"), "users/sup1")));
    await assertFails(getDoc(doc(as("offAdmin"), "payrolls/p1")));
  });
});

describe("perfiles (users)", () => {
  const stamp = (uid) => ({ updatedAt: serverTimestamp(), updatedBy: uid });

  it("cada uno lee el suyo; el admin lee todos", async () => {
    await assertSucceeds(getDoc(doc(as("sup1"), "users/sup1")));
    await assertFails(getDoc(doc(as("sup1"), "users/admin1")));
    await assertSucceeds(getDoc(doc(as("admin1"), "users/sup1")));
    await assertSucceeds(getDocs(collection(as("admin1"), "users")));
  });

  it("cada uno guarda sus preferencias, su correo y su último ingreso", async () => {
    const db = as("sup1", { email: "sup1@terra.test" });
    await assertSucceeds(setDoc(doc(db, "users/sup1"), { alias: "Sup" }, { merge: true }));
    await assertSucceeds(
      setDoc(doc(db, "users/sup1"), { faenaLayout: ["f1"], faenaLayoutUpdatedAt: serverTimestamp() }, { merge: true }),
    );
    await assertSucceeds(
      setDoc(doc(db, "users/sup1"), { email: "sup1@terra.test", lastSeenAt: serverTimestamp() }, { merge: true }),
    );
    await assertFails(setDoc(doc(db, "users/sup1"), { email: "otro@terra.test" }, { merge: true }));
    await assertFails(
      setDoc(doc(db, "users/sup1"), { lastSeenAt: Timestamp.fromDate(new Date("2020-01-01")) }, { merge: true }),
    );
  });

  it("la app anota los navegadores de la propia cuenta junto con la visita", async () => {
    const db = as("sup1", { email: "sup1@terra.test" });
    const visit = (browsers) => ({ email: "sup1@terra.test", lastSeenAt: serverTimestamp(), browsers });
    await assertSucceeds(
      setDoc(
        doc(db, "users/sup1"),
        visit({ "b-1": { browser: "Chrome", os: "Windows", kind: "computer", appVersion: "v1.4.40", lastSeenAt: serverTimestamp(), firstSeenAt: serverTimestamp() } }),
        { merge: true },
      ),
    );
    await assertSucceeds(
      setDoc(doc(db, "users/sup1"), visit({ "b-2": { browser: "Safari", lastSeenAt: serverTimestamp() }, "b-1": deleteField() }), { merge: true }),
    );
    await assertFails(setDoc(doc(db, "users/sup1"), { browsers: "b-1" }, { merge: true }));
    await assertFails(setDoc(doc(as("sup1"), "users/admin1"), { browsers: { "b-1": { browser: "Chrome" } } }, { merge: true }));
  });

  it("un admin le pone nombre a un navegador de otra cuenta, y la visita no lo borra", async () => {
    const visit = { email: "sup1@terra.test", lastSeenAt: serverTimestamp(), browsers: { "b-1": { browser: "Chrome", lastSeenAt: serverTimestamp() } } };
    await assertSucceeds(setDoc(doc(as("sup1", { email: "sup1@terra.test" }), "users/sup1"), visit, { merge: true }));

    const admin = as("admin1");
    const named = new FieldPath("browsers", "b-1", "name");
    await assertSucceeds(updateDoc(doc(admin, "users/sup1"), named, "PC Oficina", "updatedAt", serverTimestamp(), "updatedBy", "admin1"));
    await assertFails(updateDoc(doc(admin, "users/sup1"), { browsers: "b-1" }));
    await assertFails(updateDoc(doc(as("harv1"), "users/sup1"), named, "Otro"));

    await assertSucceeds(setDoc(doc(as("sup1", { email: "sup1@terra.test" }), "users/sup1"), visit, { merge: true }));
    const saved = await getDoc(doc(admin, "users/sup1"));
    expect(saved.data().browsers["b-1"].name).toBe("PC Oficina");
  });

  it("la app de escaneo anota los teléfonos de la propia cuenta y el activo", async () => {
    const db = as("harv1");
    await assertSucceeds(
      updateDoc(doc(db, "users/harv1"), {
        activeDevice: "dev-1",
        "devices.dev-1": { model: "Samsung SM-A566B", appVersion: "1.2", signedInAt: serverTimestamp(), lastSeenAt: serverTimestamp() },
      }),
    );
    await assertSucceeds(updateDoc(doc(db, "users/harv1"), { "devices.dev-1.lastSeenAt": serverTimestamp() }));
    await assertFails(updateDoc(doc(db, "users/harv1"), { activeDevice: null }));
    await assertFails(updateDoc(doc(db, "users/harv1"), { devices: "dev-1" }));
    await assertFails(updateDoc(doc(as("sup1"), "users/harv1"), { activeDevice: "dev-2" }));
  });

  it("el admin cierra la sesión de una cuenta en todos los teléfonos", async () => {
    const admin = as("admin1");
    await assertSucceeds(updateDoc(doc(admin, "users/harv1"), { activeDevice: null, ...stamp("admin1") }));
    await assertFails(updateDoc(doc(admin, "users/harv1"), { activeDevice: "dev-9", ...stamp("admin1") }));
    await assertFails(updateDoc(doc(admin, "users/harv1"), { "devices.dev-1": null, ...stamp("admin1") }));
    await assertFails(updateDoc(doc(as("sup1"), "users/harv1"), { activeDevice: null, ...stamp("sup1") }));
  });

  it("el cumpleaños lo carga un admin, como MM-DD o vacío", async () => {
    const admin = as("admin1");
    await assertSucceeds(updateDoc(doc(admin, "users/sup1"), { birthday: "12-31", ...stamp("admin1") }));
    await assertSucceeds(updateDoc(doc(admin, "users/sup1"), { birthday: "", ...stamp("admin1") }));
    await assertSucceeds(updateDoc(doc(admin, "users/admin1"), { birthday: "03-12", ...stamp("admin1") }));
    await assertFails(updateDoc(doc(admin, "users/sup1"), { birthday: "31-12", ...stamp("admin1") }));
    await assertFails(updateDoc(doc(admin, "users/sup1"), { birthday: "1990-03-12", ...stamp("admin1") }));
    await assertFails(updateDoc(doc(admin, "users/sup1"), { birthday: 312, ...stamp("admin1") }));
    // Nadie más, ni la propia cuenta.
    await assertFails(setDoc(doc(as("sup1"), "users/sup1"), { birthday: "03-12" }, { merge: true }));
    await assertFails(updateDoc(doc(as("sup1"), "users/admin1"), { birthday: "01-01" }));
  });

  it("nadie cambia su propio rol ni su suspensión", async () => {
    await assertFails(updateDoc(doc(as("sup1"), "users/sup1"), { role: "admin" }));
    await assertFails(updateDoc(doc(as("admin1"), "users/admin1"), { role: "user", ...stamp("admin1") }));
    await assertFails(updateDoc(doc(as("admin1"), "users/admin1"), { disabled: true, ...stamp("admin1") }));
  });

  it("el admin carga saludos, pero no crea perfiles", async () => {
    const db = as("admin1");
    await assertSucceeds(
      updateDoc(doc(db, "users/sup1"), { greetings: { workerAlreadyInLabor: "hola" }, ...stamp("admin1") }),
    );
    await assertFails(setDoc(doc(db, "users/newUser"), { role: "user" }));
  });

  it("el admin cambia el rol de otras cuentas, entre admin, user y harvest", async () => {
    const db = as("admin1");
    await assertSucceeds(updateDoc(doc(db, "users/sup1"), { role: "admin", ...stamp("admin1") }));
    await assertSucceeds(updateDoc(doc(db, "users/upperAdmin"), { role: "user", ...stamp("admin1") }));
    await assertSucceeds(updateDoc(doc(db, "users/offUser"), { role: "harvest", ...stamp("admin1") }));
    await assertFails(updateDoc(doc(db, "users/offUser"), { role: "root", ...stamp("admin1") }));
  });

  it("el admin suspende y reactiva otras cuentas, nunca a un admin", async () => {
    const db = as("admin1");
    await assertSucceeds(updateDoc(doc(db, "users/sup1"), { disabled: true, ...stamp("admin1") }));
    await assertFails(updateDoc(doc(db, "users/sup1"), { role: "admin", ...stamp("admin1") }));
    await assertSucceeds(updateDoc(doc(db, "users/offUser"), { disabled: false, ...stamp("admin1") }));
    await assertFails(updateDoc(doc(db, "users/upperAdmin"), { disabled: true, ...stamp("admin1") }));
    await assertFails(updateDoc(doc(db, "users/offUser"), { disabled: "yes", ...stamp("admin1") }));
  });

  it("el admin no toca las preferencias de otra cuenta", async () => {
    await assertFails(updateDoc(doc(as("admin1"), "users/sup1"), { alias: "Otro", ...stamp("admin1") }));
  });

  it("un usuario no cambia roles ni suspende", async () => {
    const db = as("sup1");
    await assertFails(updateDoc(doc(db, "users/offUser"), { disabled: false, ...stamp("sup1") }));
    await assertFails(updateDoc(doc(db, "users/admin1"), { role: "user", ...stamp("sup1") }));
  });

  it("'ADMIN' en mayúsculas también es admin", async () => {
    await assertSucceeds(getDoc(doc(as("upperAdmin"), "users/sup1")));
  });
});

describe("auditoría (logs)", () => {
  it("se agrega firmada por quien escribe, y se lee con perfil", async () => {
    const db = as("sup1");
    await assertSucceeds(addDoc(collection(db, "logs"), { uid: "sup1", action: "update", timestamp: serverTimestamp() }));
    await assertFails(addDoc(collection(db, "logs"), { uid: "admin1", action: "update" }));
    await assertSucceeds(getDoc(doc(db, "logs/l1")));
  });

  it("no se edita ni se borra, ni siendo admin", async () => {
    const db = as("admin1");
    await assertFails(updateDoc(doc(db, "logs/l1"), { action: "delete" }));
    await assertFails(deleteDoc(doc(db, "logs/l1")));
  });
});

describe("cola del backend (functionJobs)", () => {
  // Job con la forma que encola la Consola admin.
  const functionJob = (requestedBy, extra = {}) => ({
    type: "ping",
    status: "pending",
    requestedBy,
    requestedByEmail: "admin@terra.test",
    requestedAt: serverTimestamp(),
    ...extra,
  });

  it("un admin encola a su nombre y en pending", async () => {
    const db = as("admin1");
    await assertSucceeds(addDoc(collection(db, "functionJobs"), functionJob("admin1")));
    await assertFails(addDoc(collection(db, "functionJobs"), functionJob("admin1", { status: "done" })));
    await assertFails(addDoc(collection(db, "functionJobs"), functionJob("sup1")));
    await assertSucceeds(getDoc(doc(db, "functionJobs/j1")));
  });

  it("nadie más encola, lee ni toca un job", async () => {
    await assertFails(addDoc(collection(as("sup1"), "functionJobs"), functionJob("sup1")));
    await assertFails(addDoc(collection(anon(), "functionJobs"), functionJob(null)));
    await assertFails(getDoc(doc(as("sup1"), "functionJobs/j1")));
    await assertFails(updateDoc(doc(as("admin1"), "functionJobs/j1"), { status: "pending" }));
  });
});

describe("cuentas de cosecha (rol harvest)", () => {
  it("no leen ni escriben el resto de la app", async () => {
    const db = as("harv1");
    await assertFails(getDoc(doc(db, "payrolls/p1")));
    await assertFails(setDoc(doc(db, "payrolls/p2"), { total: 1 }));
    await assertFails(setDoc(doc(db, "workdays/wd-1"), { amount: 1 }));
    await assertFails(getDocs(collection(db, "cycles")));
    await assertFails(getDoc(doc(db, "logs/l1")));
    await assertFails(getDoc(doc(db, "commitmentNotifications/2026-10-16")));
    await assertFails(setDoc(doc(db, "qrPrefixes/HP"), { cycleId: "otro" }, { merge: true }));
  });

  it("leen lo de la cosecha", async () => {
    const db = as("harv1");
    await assertSucceeds(getDoc(doc(db, "harvestWorkers/11111111-1")));
    await assertSucceeds(getDocs(collection(db, "qrPrefixes")));
    await assertSucceeds(getDoc(doc(db, "harvestWeights/w1")));
    await assertSucceeds(getDoc(doc(db, "catalogs/qualities")));
    await assertSucceeds(getDocs(collection(db, "groupLeader")));
  });

  it("agregan y corrigen pesajes, pero no los borran", async () => {
    const db = as("harv1");
    const manual = { prefix: "HP", rut: "11111111-1", amount: 8, dateKey: "2026-10-08", idQr: "", supervisor: "Ana", createdBy: "harv1" };
    await assertSucceeds(setDoc(doc(db, "harvestWeights/w9"), manual));
    await assertSucceeds(updateDoc(doc(db, "harvestWeights/w1"), { amount: 14, updatedBy: "harv1" }));
    await assertFails(setDoc(doc(db, "harvestWeights/w10"), { ...manual, amount: -1 }));
    await assertFails(updateDoc(doc(db, "harvestWeights/w1"), { dateKey: "08-10-2026" }));
    await assertFails(deleteDoc(doc(db, "harvestWeights/w1")));
  });

  it("editan lo esencial de una ficha, con los datos bancarios", async () => {
    const db = as("harv1");
    await assertSucceeds(
      updateDoc(doc(db, "worker/11111111-1"), { bankDetails: ["11111111-1", "999", "3", "012"], paymentName: "", email: "ana@terra.test" }),
    );
    await assertSucceeds(updateDoc(doc(db, "worker/11111111-1"), { idQr: ["HP-009"], groupLeader: ["Pedro", "Juan"] }));
    await assertFails(updateDoc(doc(db, "worker/11111111-1"), { address: "Calle 1" }));
    await assertFails(updateDoc(doc(db, "worker/11111111-1"), { name: "Otra" }));
    await assertFails(updateDoc(doc(db, "worker/11111111-1"), { rut: "99999999-9" }));
    await assertFails(deleteDoc(doc(db, "worker/11111111-1")));
  });

  it("dan de alta una ficha con lo esencial, nada más", async () => {
    const db = as("harv1");
    await assertSucceeds(
      setDoc(doc(db, "worker/55555555-5"), { name: "ELENA", rut: "55555555-5", idQr: ["HP-005"], groupLeader: ["Juan"], bankDetails: ["55555555-5", "1", "3", "012"] }),
    );
    await assertFails(setDoc(doc(db, "worker/66666666-6"), { name: "FABI", rut: "66666666-6", idQr: [], pensionFund: "Modelo" }));
  });

  it("dejan su registro de lecturas y avisan lo que falta en la ayuda", async () => {
    const db = as("harv1");
    await assertSucceeds(setDoc(doc(db, "readLogs/2026-11-30_harv1_local"), { date: "2026-11-30", userId: "harv1", env: "local" }));
    await assertFails(setDoc(doc(db, "readLogs/2026-11-30_sup1_local"), { date: "2026-11-30", userId: "sup1", env: "local" }));
    await assertSucceeds(getDoc(doc(db, "readLogConfig/main")));
    await assertSucceeds(setDoc(doc(db, "helpQuestions/q1"), { question: "cómo corrijo un pesaje" }));
    await assertFails(getDoc(doc(db, "helpQuestions/q1")));
  });

  it("una cuenta con perfil sigue entrando a todo", async () => {
    const db = as("sup1");
    await assertSucceeds(getDoc(doc(db, "logs/l1")));
    await assertSucceeds(setDoc(doc(db, "workdays/wd-1"), { amount: 1 }));
  });
});

describe("ficha esencial (harvestWorkers)", () => {
  it("se lee con perfil, pero nadie la escribe desde la app", async () => {
    await assertSucceeds(getDoc(doc(as("sup1"), "harvestWorkers/11111111-1")));
    await assertFails(getDoc(doc(anon(), "harvestWorkers/11111111-1")));
    await assertFails(setDoc(doc(as("admin1"), "harvestWorkers/22222222-2"), { name: "Beto" }));
    await assertFails(updateDoc(doc(as("sup1"), "harvestWorkers/11111111-1"), { name: "Otra" }));
    await assertFails(deleteDoc(doc(as("admin1"), "harvestWorkers/11111111-1")));
  });
});

describe("árbol de asistencia (attendanceCycles)", () => {
  it("se lee con perfil, pero nadie lo escribe desde la app", async () => {
    await assertSucceeds(getDoc(doc(as("harv1"), "attendanceCycles/c1")));
    await assertSucceeds(getDocs(collection(as("sup1"), "attendanceCycles")));
    await assertFails(getDoc(doc(anon(), "attendanceCycles/c1")));
    await assertFails(setDoc(doc(as("admin1"), "attendanceCycles/c2"), { faenaId: "f1" }));
    await assertFails(updateDoc(doc(as("sup1"), "attendanceCycles/c1"), { cycleLabel: "Otra" }));
    await assertFails(deleteDoc(doc(as("admin1"), "attendanceCycles/c1")));
  });

  it("el ciclo con los precios sigue cerrado para una cuenta de terreno", async () => {
    await assertFails(getDoc(doc(as("harv1"), "cycles/c1")));
    await assertFails(getDocs(collection(as("harv1"), "faenas")));
  });
});

describe("empresas (companies)", () => {
  it("una cuenta de terreno lee la empresa del pie de la imagen, y no la escribe", async () => {
    await assertSucceeds(getDoc(doc(as("harv1"), "companies/emp1")));
    await assertSucceeds(getDocs(collection(as("harv1"), "companies")));
    await assertFails(getDoc(doc(anon(), "companies/emp1")));
    await assertFails(updateDoc(doc(as("harv1"), "companies/emp1"), { razonSocial: "Otra" }));
    await assertFails(deleteDoc(doc(as("harv1"), "companies/emp1")));
  });

  it("la oficina sigue administrándolas", async () => {
    await assertSucceeds(setDoc(doc(as("sup1"), "companies/emp2"), { rut: "76000000-K", enabled: true }));
  });
});

describe("planillas de asistencia (attendanceSheets)", () => {
  const sheet = (extra = {}) => ({ date: "2026-12-08", faenaId: "f1", supervisorUid: "harv1", status: "open", ...extra });

  it("una cuenta de terreno crea las suyas, con su uid en el id", async () => {
    const db = as("harv1");
    await assertSucceeds(setDoc(doc(db, "attendanceSheets/2026-12-08__f1__harv1"), sheet()));
    // El id termina en el uid de otra persona.
    await assertFails(setDoc(doc(db, "attendanceSheets/2026-12-08__f1__harv2"), sheet({ supervisorUid: "harv2" })));
    // El id es suyo, pero la planilla dice que es de otra persona.
    await assertFails(setDoc(doc(db, "attendanceSheets/2026-12-08__f2__harv1"), sheet({ supervisorUid: "harv2" })));
    // Nace cerrada.
    await assertFails(setDoc(doc(db, "attendanceSheets/2026-12-09__f1__harv1"), sheet({ status: "closed" })));
  });

  it("lee las suyas y no las ajenas", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "attendanceSheets/2026-12-07__f1__harv2"), sheet({ supervisorUid: "harv2" }));
    });
    const db = as("harv1");
    await assertSucceeds(getDoc(doc(db, SHEET)));
    await assertFails(getDoc(doc(db, "attendanceSheets/2026-12-07__f1__harv2")));
    await assertSucceeds(getDocs(query(collection(db, "attendanceSheets"), where("supervisorUid", "==", "harv1"))));
    // Sin el filtro, la consulta traería las de todos.
    await assertFails(getDocs(collection(db, "attendanceSheets")));
  });

  it("lee la planilla del día antes de abrirla, cuando todavía no existe", async () => {
    const db = as("harv1");
    await assertSucceeds(getDoc(doc(db, "attendanceSheets/2026-12-20__f1__harv1")));
    await assertFails(getDoc(doc(db, "attendanceSheets/2026-12-20__f1__harv2")));
  });

  it("la edita mientras está abierta, la cierra y no la reabre", async () => {
    const db = as("harv1");
    await assertSucceeds(updateDoc(doc(db, SHEET), { laborText: "Máquinas de frambuesa", endTime: "20:00" }));
    await assertFails(updateDoc(doc(db, SHEET), { date: "2026-12-08" }));
    await assertFails(updateDoc(doc(db, SHEET), { faenaId: "f2" }));
    await assertFails(updateDoc(doc(db, SHEET), { supervisorUid: "harv2" }));
    await assertSucceeds(updateDoc(doc(db, SHEET), { status: "closed", closedBy: "harv1" }));
    await assertFails(updateDoc(doc(db, CLOSED_SHEET), { status: "open" }));
    await assertFails(updateDoc(doc(db, CLOSED_SHEET), { notes: "otra cosa" }));
  });

  it("nadie borra una planilla, ni la oficina", async () => {
    await assertFails(deleteDoc(doc(as("harv1"), SHEET)));
    await assertFails(deleteDoc(doc(as("sup1"), SHEET)));
    await assertFails(deleteDoc(doc(as("admin1"), SHEET)));
  });

  it("la oficina las lee y las corrige", async () => {
    await assertSucceeds(getDocs(collection(as("sup1"), "attendanceSheets")));
    await assertSucceeds(updateDoc(doc(as("admin1"), CLOSED_SHEET), { notes: "corregida en la oficina" }));
  });
});

describe("asistencias (attendanceSheets/{id}/entries)", () => {
  it("se registran con la hora del servidor, en una planilla propia y abierta", async () => {
    const db = as("harv1");
    await assertSucceeds(setDoc(doc(db, `${SHEET}/entries/22222222-2`), entry()));
    // El id del documento es el del trabajador: nadie queda dos veces.
    await assertFails(setDoc(doc(db, `${SHEET}/entries/33333333-3`), entry()));
    // `serverAt` tiene que ser la hora del servidor, no una del teléfono.
    await assertFails(
      setDoc(doc(db, `${SHEET}/entries/44444444-4`), entry({ workerId: "44444444-4", serverAt: Timestamp.fromDate(new Date("2020-01-01")) })),
    );
    // Una planilla cerrada no recibe más asistencias.
    await assertFails(setDoc(doc(db, `${CLOSED_SHEET}/entries/22222222-2`), entry()));
  });

  it("no entra a la planilla de otra persona", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "attendanceSheets/2026-12-07__f1__harv2"), { date: "2026-12-07", faenaId: "f1", supervisorUid: "harv2", status: "open" });
    });
    const db = as("harv1");
    await assertFails(setDoc(doc(db, "attendanceSheets/2026-12-07__f1__harv2/entries/22222222-2"), entry()));
    await assertFails(getDoc(doc(db, "attendanceSheets/2026-12-07__f1__harv2/entries/22222222-2")));
  });

  it("se anulan con motivo; no se borran ni se reescribe cómo se registraron", async () => {
    const db = as("harv1");
    await assertSucceeds(updateDoc(doc(db, `${SHEET}/entries/11111111-1`), { voidedAt: serverTimestamp(), voidedBy: "harv1", voidReason: "se retiró antes" }));
    await assertSucceeds(updateDoc(doc(db, `${SHEET}/entries/11111111-1`), { state: "earlyLeave" }));
    await assertFails(updateDoc(doc(db, `${SHEET}/entries/11111111-1`), { idMethod: "manual" }));
    await assertFails(updateDoc(doc(db, `${SHEET}/entries/11111111-1`), { deviceAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, `${SHEET}/entries/11111111-1`), { serverAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(db, `${SHEET}/entries/11111111-1`)));
    await assertFails(deleteDoc(doc(as("admin1"), `${SHEET}/entries/11111111-1`)));
  });

  it("la oficina las lee", async () => {
    await assertSucceeds(getDocs(collection(as("sup1"), `${SHEET}/entries`)));
  });
});

describe("solicitudes de alta (workerRequests)", () => {
  it("una cuenta de terreno pide un alta a su nombre y lee las suyas", async () => {
    const db = as("harv1");
    const request = { name: "Nueva Persona", rut: "33333333-3", status: "pending", requestedBy: "harv1", idMethod: "manual" };
    await assertSucceeds(setDoc(doc(db, "workerRequests/r1"), request));
    await assertFails(setDoc(doc(db, "workerRequests/r2"), { ...request, requestedBy: "harv2" }));
    await assertFails(setDoc(doc(db, "workerRequests/r3"), { ...request, status: "linked" }));
    await assertSucceeds(getDoc(doc(db, "workerRequests/r1")));
    // Resolverla es de la oficina.
    await assertFails(updateDoc(doc(db, "workerRequests/r1"), { status: "linked" }));
    await assertSucceeds(updateDoc(doc(as("sup1"), "workerRequests/r1"), { status: "linked", workerId: "33333333-3" }));
  });
});

describe("fichas de ingreso (hirings, onboardingLinks, onboardingForms)", () => {
  it("una cuenta con perfil crea la contratación y sus links, y resuelve las fichas", async () => {
    const db = as("sup1");
    await assertSucceeds(setDoc(doc(db, "hirings/h2"), { employerId: "e1", principalId: "p1", status: "open" }));
    await assertSucceeds(setDoc(doc(db, "onboardingLinks/tok2"), { hiringId: "h2", maxUses: 5, usedCount: 0, revoked: false }));
    await assertSucceeds(updateDoc(doc(db, "onboardingLinks/tok1"), { revoked: true }));
    await assertSucceeds(getDoc(doc(db, "onboardingForms/f1")));
    await assertSucceeds(updateDoc(doc(db, "onboardingForms/f1"), { status: "applied", workerId: "33333333-3" }));
  });

  it("sin perfil, sin sesión o con el rol de terreno no se ven ni se escriben", async () => {
    for (const db of [anon(), stranger(), as("harv1"), as("offUser")]) {
      await assertFails(getDoc(doc(db, "onboardingForms/f1")));
      await assertFails(getDocs(collection(db, "onboardingForms")));
      await assertFails(setDoc(doc(db, "onboardingForms/f2"), { linkId: "tok1", rut: "44444444-4", status: "pending" }));
      await assertFails(getDoc(doc(db, "onboardingLinks/tok1")));
      await assertFails(updateDoc(doc(db, "onboardingLinks/tok1"), { usedCount: 0 }));
      await assertFails(getDoc(doc(db, "hirings/h1")));
    }
  });
});

describe("avisos de Cheques y pagos (commitmentNotifications)", () => {
  it("se leen con perfil, pero nadie los escribe desde la app", async () => {
    await assertSucceeds(getDoc(doc(as("sup1"), "commitmentNotifications/2026-10-16")));
    await assertFails(getDoc(doc(anon(), "commitmentNotifications/2026-10-16")));
    await assertFails(setDoc(doc(as("admin1"), "commitmentNotifications/2026-10-17"), { status: "sent" }));
    await assertFails(deleteDoc(doc(as("admin1"), "commitmentNotifications/2026-10-16")));
  });

  it("los vencimientos y su configuración son colecciones de la app", async () => {
    await assertSucceeds(setDoc(doc(as("sup1"), "commitments/c1"), { kind: "chequeIssued", status: "pending" }));
    await assertSucceeds(setDoc(doc(as("admin1"), "commitmentConfig/main"), { recipients: [] }));
    await assertFails(setDoc(doc(anon(), "commitments/c2"), { kind: "payment" }));
  });
});

describe("portal de trabajadores (portalPayslips, portalMeta, portalIndex)", () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "portalPayslips/11111111-1"), { payrollId: "p1", workers: [{ rut: "11111111-1" }] });
      await setDoc(doc(db, "portalPayslips/11111111-1/payslips/p1"), { payrollId: "p1", workers: [{ rut: "11111111-1" }] });
      await setDoc(doc(db, "portalPayslips/11111111-1/payslips/p2"), { payrollId: "p2", workers: [{ rut: "11111111-1" }] });
      await setDoc(doc(db, "portalPayslips/22222222-2/payslips/p1"), { payrollId: "p1", workers: [{ rut: "22222222-2" }] });
      await setDoc(doc(db, "portalMeta/current"), { version: 2, payrolls: [{ payrollId: "p2" }, { payrollId: "p1" }] });
      await setDoc(doc(db, "portalIndex/p1"), { payrollId: "p1", ruts: ["11111111-1", "22222222-2"] });
    });
  });

  it("sin sesión se leen las fichas de un RUT y la lista de publicadas", async () => {
    await assertSucceeds(getDoc(doc(anon(), "portalPayslips/11111111-1")));
    await assertSucceeds(getDoc(doc(anon(), "portalPayslips/22222222-2")));
    await assertSucceeds(getDoc(doc(anon(), "portalPayslips/11111111-1/payslips/p1")));
    await assertSucceeds(getDocs(collection(anon(), "portalPayslips/11111111-1/payslips")));
    await assertSucceeds(getDocs(collection(anon(), "portalPayslips/33333333-3/payslips")));
    await assertSucceeds(getDoc(doc(anon(), "portalMeta/current")));
  });

  it("solo un admin lista las fichas de todos los RUT", async () => {
    await assertFails(getDocs(collection(anon(), "portalPayslips")));
    await assertFails(getDocs(collection(as("sup1"), "portalPayslips")));
    await assertFails(getDocs(query(collection(anon(), "portalPayslips"), where("payrollId", "==", "p1"))));
    await assertFails(getDocs(collectionGroup(anon(), "payslips")));
    await assertFails(getDocs(query(collectionGroup(as("sup1"), "payslips"), where("payrollId", "==", "p1"))));
    await assertSucceeds(getDocs(collection(as("admin1"), "portalPayslips")));
    await assertSucceeds(getDocs(collectionGroup(as("admin1"), "payslips")));
  });

  it("los RUT de cada nómina publicada los lee solo un admin", async () => {
    await assertFails(getDoc(doc(anon(), "portalIndex/p1")));
    await assertFails(getDoc(doc(as("sup1"), "portalIndex/p1")));
    await assertFails(getDocs(collection(as("sup1"), "portalIndex")));
    await assertSucceeds(getDoc(doc(as("admin1"), "portalIndex/p1")));
  });

  it("nadie las escribe desde la app: las publica la función", async () => {
    await assertFails(setDoc(doc(as("admin1"), "portalPayslips/11111111-1"), { payrollId: "p2" }));
    await assertFails(setDoc(doc(as("admin1"), "portalPayslips/11111111-1/payslips/p3"), { payrollId: "p3" }));
    await assertFails(deleteDoc(doc(as("admin1"), "portalPayslips/11111111-1/payslips/p1")));
    await assertFails(setDoc(doc(as("sup1"), "portalMeta/current"), { payrollId: "p2" }));
    await assertFails(setDoc(doc(as("admin1"), "portalIndex/p1"), { ruts: [] }));
    await assertFails(deleteDoc(doc(as("admin1"), "portalPayslips/11111111-1")));
    await assertFails(setDoc(doc(anon(), "portalPayslips/33333333-3/payslips/p1"), { payrollId: "p1" }));
  });
});

describe("escáner y apps de cosecha, sin sesión", () => {
  it("leen lo que usan", async () => {
    const db = anon();
    await assertSucceeds(getDoc(doc(db, "worker/11111111-1")));
    await assertSucceeds(getDocs(collection(db, "worker")));
    await assertSucceeds(getDoc(doc(db, "catalogs/qualities")));
    await assertSucceeds(getDocs(collection(db, "groupLeader")));
    await assertSucceeds(getDocs(collection(db, "qrPrefixes")));
    await assertSucceeds(
      getDocs(query(collection(db, "harvestWeights"), where("prefix", "==", "HP"), where("dateKey", "==", "2026-10-07"), limit(1))),
    );
    await assertSucceeds(getDoc(doc(db, "weights/2026-10-01")));
    await assertSucceeds(getDocs(collection(db, "weights/2026-10-01/entry")));
  });

  it("el escáner asigna QR y líder, y completa el RUT si falta", async () => {
    const db = anon();
    await assertSucceeds(updateDoc(doc(db, "worker/11111111-1"), { idQr: ["HP-001", "XX-7"] }));
    await assertSucceeds(updateDoc(doc(db, "worker/11111111-1"), { groupLeader: ["Pedro", "Juan"] }));
    await assertSucceeds(updateDoc(doc(db, "worker/22222222-2"), { idQr: ["HP-002"], rut: "22222222-2" }));
  });

  it("pero no toca cuentas bancarias, nombres ni un RUT que ya está", async () => {
    const db = anon();
    await assertFails(updateDoc(doc(db, "worker/11111111-1"), { bankDetails: ["1", "2", "3", "4"] }));
    await assertFails(updateDoc(doc(db, "worker/11111111-1"), { name: "Otra" }));
    await assertFails(updateDoc(doc(db, "worker/11111111-1"), { rut: "99999999-9" }));
    // Reemplazo completo del documento.
    await assertFails(setDoc(doc(db, "worker/11111111-1"), { name: "Ana", rut: "11111111-1", idQr: ["HP-001"] }));
    await assertFails(deleteDoc(doc(db, "worker/11111111-1")));
  });

  it("da de alta trabajadores con nombre, RUT y QR, nada más", async () => {
    const db = anon();
    await assertSucceeds(setDoc(doc(db, "worker/33333333-3"), { name: "Caro", rut: "33333333-3", idQr: ["HP-003"] }));
    await assertFails(
      setDoc(doc(db, "worker/44444444-4"), { name: "Dani", rut: "44444444-4", idQr: [], bankDetails: ["x"] }),
    );
  });

  it("mueve el padrón del prefijo, no su configuración", async () => {
    const db = anon();
    await assertSucceeds(updateDoc(doc(db, "qrPrefixes/HP"), { "padron.HP-002": { rut: "22222222-2", name: "Beto" } }));
    await assertSucceeds(updateDoc(doc(db, "qrPrefixes/HP"), { "padron.HP-001": deleteField() }));
    // Prefijo nuevo, creado con merge.
    await assertSucceeds(setDoc(doc(db, "qrPrefixes/XX"), { padron: { "XX-1": { rut: "1-9", name: "X" } } }, { merge: true }));
    await assertFails(updateDoc(doc(db, "qrPrefixes/HP"), { cycleId: "otro" }));
    await assertFails(deleteDoc(doc(db, "qrPrefixes/HP")));
  });

  it("crea pesajes con la forma del escáner y nada distinto", async () => {
    const db = anon();
    await assertSucceeds(setDoc(doc(db, "harvestWeights/w2"), weight()));
    await assertFails(setDoc(doc(db, "harvestWeights/w3"), weight({ paid: true })));
    await assertFails(setDoc(doc(db, "harvestWeights/w4"), weight({ amount: -1 })));
    await assertFails(setDoc(doc(db, "harvestWeights/w5"), weight({ dateKey: "07-10-2026" })));
    await assertFails(setDoc(doc(db, "harvestWeights/w6"), weight({ cycleId: "c1" })));
    const { rut: _rut, ...withoutRut } = weight();
    await assertFails(setDoc(doc(db, "harvestWeights/w7"), withoutRut));
  });

  it("reintentar un pesaje tal cual vale; cambiarlo o borrarlo no", async () => {
    const db = anon();
    await assertSucceeds(setDoc(doc(db, "harvestWeights/w1"), weight()));
    await assertFails(updateDoc(doc(db, "harvestWeights/w1"), { amount: 500 }));
    await assertFails(deleteDoc(doc(db, "harvestWeights/w1")));
  });
});
