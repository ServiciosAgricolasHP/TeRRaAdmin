// Los datos de las capturas de la ayuda: una faena, un ciclo y su gente,
// inventados de punta a punta (el repo es público). Escribe solo en los
// emuladores: sin FIRESTORE_EMULATOR_HOST y FIREBASE_AUTH_EMULATOR_HOST no
// hace nada.
import { createRequire } from "node:module";

const require = createRequire(new URL("../../functions/package.json", import.meta.url));
const { initializeApp, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { FieldValue, getFirestore, Timestamp } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");

export const DEMO_PROJECT = "demo-terra-test";
export const DEMO_USER = { email: "demo@terra.test", password: "demo1234", alias: "Demo" };
export const DEMO_CYCLE = "C1";
export const DEMO_DAYS = ["2026-10-05", "2026-10-06", "2026-10-07", "2026-10-08", "2026-10-09"];

// Dígito verificador de un RUT (módulo 11).
function rutDv(num) {
  let sum = 0;
  let mul = 2;
  for (const d of String(num).split("").reverse()) {
    sum += Number(d) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  const r = 11 - (sum % 11);
  return r === 11 ? "0" : r === 10 ? "K" : String(r);
}
export const rut = (num) => `${num}-${rutDv(num)}`;

export const DEMO_WORKERS = [
  { num: 15234561, name: "Ana Pérez Soto", leader: "GRUPO NORTE" },
  { num: 16345672, name: "Bruno Díaz Mella", leader: "GRUPO NORTE" },
  { num: 17456783, name: "Carla Rojas Fuentes", leader: "GRUPO NORTE" },
  { num: 18567894, name: "Diego Muñoz Vera", leader: "GRUPO SUR" },
  { num: 19678905, name: "Elena Castro Paz", leader: "GRUPO SUR", monthly: true },
  { num: 20789016, name: "Felipe Torres Lagos", leader: "GRUPO SUR" },
  { num: 21890127, name: "Gloria Herrera Pino", leader: "GRUPO SUR", notInCycle: true },
].map((w) => ({ ...w, rut: rut(w.num), id: rut(w.num) }));

// Vacía la base del emulador, para que cada guía parta de los mismos datos.
export async function clearDemo() {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  if (!host) throw new Error("Los datos de la ayuda se borran solo en el emulador (falta FIRESTORE_EMULATOR_HOST).");
  const res = await fetch(`http://${host}/emulator/v1/projects/${DEMO_PROJECT}/databases/hpdatabase/documents`, { method: "DELETE" });
  if (!res.ok) throw new Error(`No se pudo vaciar el emulador (${res.status}).`);
}

export async function seedDemo() {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error("Los datos de la ayuda se siembran solo en los emuladores (falta FIRESTORE_EMULATOR_HOST o FIREBASE_AUTH_EMULATOR_HOST).");
  }
  if (!getApps().length) initializeApp({ projectId: DEMO_PROJECT });
  const db = getFirestore("hpdatabase");
  const auth = getAuth();

  let user;
  try {
    user = await auth.getUserByEmail(DEMO_USER.email);
  } catch {
    user = await auth.createUser({ email: DEMO_USER.email, password: DEMO_USER.password });
  }
  await db.collection("users").doc(user.uid).set({ role: "admin", email: DEMO_USER.email, alias: DEMO_USER.alias });
  // La marca de acceso que en producción pone `syncAccessClaim`: sin ella,
  // storage.rules rechaza los adjuntos.
  await auth.setCustomUserClaims(user.uid, { appAccess: true });
  await db.collection("indicators").doc("main").set({ sueldoBase: 539000, dia: 17967, hora: 4790 });

  for (const leader of ["GRUPO NORTE", "GRUPO SUR"]) {
    await db.collection("groupLeader").doc(leader.replace(/\s+/g, "_")).set({ name: leader, habilitado: true });
  }
  for (const w of DEMO_WORKERS) {
    await db.collection("worker").doc(w.id).set({
      rut: w.rut, name: w.name, groupLeader: [w.leader], email: "", idQr: [],
      bankDetails: [w.rut, String(w.num), 3, "012"],
    });
  }

  await db.collection("faenas").doc("F1").set({ name: "Fundo Los Aromos", createdAt: new Date("2026-09-01") });
  await db.collection("subfaenas").doc("S1").set({ name: "Cuartel Norte", faenaId: "F1", createdAt: new Date("2026-09-01") });

  const inCycle = DEMO_WORKERS.filter((w) => !w.notInCycle);
  await db.collection("cycles").doc(DEMO_CYCLE).set({
    label: "Fundo Los Aromos/Cuartel Norte/Ciclo 1",
    faenaId: "F1",
    subfaenaId: "S1",
    status: "open",
    startDate: DEMO_DAYS[0],
    days: DEMO_DAYS,
    labors: [{
      id: "L1",
      name: "Principal",
      type: "main",
      workers: inCycle.map((w) => ({ rut: w.rut, id: w.id, name: w.name, ...(w.monthly ? { monthly: true } : {}) })),
    }],
    dayPrices: { L1: Object.fromEntries(DEMO_DAYS.map((d) => [d, { "0_0": { price: 30000, mode: "unit" } }])) },
    dayNotesByLabor: {},
    createdAt: new Date("2026-10-04"),
  });

  // Los tres primeros días ya anotados; el resto, por anotar en la guía.
  const batch = db.batch();
  for (const w of inCycle) {
    for (const d of DEMO_DAYS.slice(0, 3)) {
      const data = w.monthly
        ? { amount: 0, attendanceOnly: true }
        : { amount: 30000, qty: 1 };
      batch.set(db.collection("workdays").doc(`${DEMO_CYCLE}__L1__${w.rut}__${d}`), {
        cycleId: DEMO_CYCLE, laborId: "L1", workerRut: w.rut, workerId: w.id, date: d, payrollId: null, ...data,
      });
    }
  }
  await batch.commit();
  return { uid: user.uid };
}

// Un ciclo con una labor de cada tipo que tiene precios propios (cosecha, a
// trato, a trato por etapas y jornadas con horas extras), en otra faena, para
// la guía de precios. Tres días, cuatro personas y algo de producción.
export const LABOR_TYPES_CYCLE = "C2";

export async function seedLaborTypes() {
  const db = getFirestore("hpdatabase");
  const days = DEMO_DAYS.slice(0, 3);
  const people = DEMO_WORKERS.slice(0, 4);
  const workers = people.map((w) => ({ rut: w.rut, id: w.id, name: w.name }));
  await db.collection("faenas").doc("F2").set({ name: "Agrícola Santa Elena", createdAt: new Date("2026-09-15") });
  await db.collection("subfaenas").doc("S2").set({ name: "Parronal", faenaId: "F2", createdAt: new Date("2026-09-15") });

  const perDay = (entry) => Object.fromEntries(days.map((d, i) => [d, typeof entry === "function" ? entry(d, i) : entry]));
  await db.collection("cycles").doc(LABOR_TYPES_CYCLE).set({
    label: "Agrícola Santa Elena/Parronal/Ciclo 1",
    faenaId: "F2",
    subfaenaId: "S2",
    status: "open",
    startDate: days[0],
    days,
    labors: [
      { id: "L2", name: "Cosecha", type: "cosecha", workers },
      { id: "L3", name: "Poda", type: "trato", tratoType: 0, workers },
      {
        id: "L4", name: "Embalaje", type: "tratoEtapas", workers,
        stages: [{ id: "s1", name: "Armado", counts: false }, { id: "s2", name: "Embalado", counts: true }],
      },
      { id: "L5", name: "Riego", type: "tratoHE", workers, baseDayDefault: 30000, overtimeRate: 5000, bonusManejo: 5000, bonusSupervision: 8000 },
    ],
    dayPrices: {
      L2: perDay({ "0_1": { price: 350, mode: "unit" }, "1_0": { price: 200, mode: "unit" } }),
      L3: perDay((d, i) => ({
        t0: { price: 120, mode: "unit", unit: 3 },
        ...(i === 0 ? { t1: { price: 15000, mode: "flat" } } : {}),
      })),
      L4: perDay({ s1: { price: 50, mode: "unit" }, s2: { price: 80, mode: "unit" } }),
      L5: {
        [days[0]]: { "0_0": { price: 30000, mode: "normal", isHoliday: false } },
        [days[1]]: { "0_0": { price: 0, mode: "overtimeOnly", isHoliday: false } },
        [days[2]]: { "0_0": { price: 45000, mode: "normal", isHoliday: true } },
      },
    },
    dayNotesByLabor: {},
    createdAt: new Date("2026-10-04"),
  });

  const batch = db.batch();
  const wd = (labor, w, date, ck, data) =>
    batch.set(db.collection("workdays").doc(`${LABOR_TYPES_CYCLE}__${labor}__${w.rut}__${date}__${ck}`), {
      cycleId: LABOR_TYPES_CYCLE, laborId: labor, workerRut: w.rut, workerId: w.id, date, payrollId: null, ...data,
    });
  people.forEach((w, i) => {
    days.forEach((d, j) => {
      const kilos = 18 + i * 3 + j * 2;
      wd("L2", w, d, "0_1", { qualityX: 0, containerY: 1, qty: kilos, amount: kilos * 350 });
      const plants = 90 + i * 10 + j * 5;
      wd("L3", w, d, "t0", { qty: plants, amount: plants * 120 });
      const boxes = 40 + i * 4;
      wd("L4", w, d, "s2", { stageId: "s2", qty: boxes, amount: boxes * 80 });
    });
  });
  await batch.commit();
}

// Para las guías de Nómina: dos personas del Grupo Sur cobran en efectivo, así
// la nómina tiene transferencias y efectivo, y también las de `alsoCash`.
export async function seedCashWorkers(alsoCash = []) {
  const db = getFirestore("hpdatabase");
  const names = ["Diego Muñoz Vera", "Felipe Torres Lagos", ...alsoCash];
  for (const w of DEMO_WORKERS.filter((x) => names.includes(x.name))) {
    await db.collection("worker").doc(w.id).update({ bankDetails: [w.rut, "", 0, "EFE"] });
  }
}

// Una ficha duplicada de Ana Pérez, como la que crea la importación de
// cosecha con el RUT provisorio que le dio otra empresa, con dos días en el
// ciclo de demo: uno que Ana no tiene y otro que choca con el suyo.
export const DUPLICATE_WORKER = { id: rut(31234567), name: "Ana Perez Soto" };

export async function seedDuplicateWorker() {
  const db = getFirestore("hpdatabase");
  const w = DUPLICATE_WORKER;
  await db.collection("worker").doc(w.id).set({
    rut: w.id, name: w.name, groupLeader: ["EXTRANJEROS"], bankDetails: [w.id, w.id.split("-")[0], 3, "EFE"], updatedAt: FieldValue.serverTimestamp(),
  });
  for (const d of [DEMO_DAYS[2], DEMO_DAYS[3]]) {
    await db.collection("workdays").doc(`${DEMO_CYCLE}__L1__${w.id}__${d}`).set({
      cycleId: DEMO_CYCLE, laborId: "L1", workerRut: w.id, workerId: w.id, date: d, payrollId: null, amount: 30000, qty: 1,
    });
  }
}

// La fecha de creación de las nóminas la pone el servidor: se fija al día de
// las capturas, así no cambian con el día en que se generan.
export async function pinPayrollDates() {
  const db = getFirestore("hpdatabase");
  const snap = await db.collection("payrolls").get();
  for (const d of snap.docs) {
    await d.ref.update({ createdAt: Timestamp.fromDate(new Date("2026-10-09T10:30:00-03:00")), updatedAt: FieldValue.serverTimestamp() });
  }
}

// Una corrección en la grilla después de generar la nómina: el último día
// anotado de Ana Pérez pasa de $30.000 a $35.000.
export async function correctDemoDay() {
  const db = getFirestore("hpdatabase");
  const ana = DEMO_WORKERS[0];
  await db.collection("workdays").doc(`${DEMO_CYCLE}__L1__${ana.rut}__${DEMO_DAYS[2]}`)
    .update({ amount: 35000, updatedAt: FieldValue.serverTimestamp() });
}

// Para la guía de anticipos y bonos: un anticipo en dos cuotas, uno sin
// cuotas y un bono, todos pendientes.
export async function seedAdvances() {
  const db = getFirestore("hpdatabase");
  const [ana, bruno, carla] = DEMO_WORKERS;
  const base = (w) => ({ workerRut: w.rut, workerId: w.id, workerName: w.name, status: "pending", amountPaid: 0, payments: [], appliedPayrollId: null });
  await db.collection("advances").doc("A1").set({
    ...base(ana), type: "anticipo", amount: 50000, date: "2026-10-01", note: "Arreglo de la bicicleta",
    installments: { count: 2, amount: 25000, cadence: "porPago" }, createdAt: new Date("2026-10-01T12:00:00-03:00"),
  });
  await db.collection("advances").doc("A2").set({
    ...base(bruno), type: "anticipo", amount: 20000, date: "2026-10-03", note: "", installments: null,
    createdAt: new Date("2026-10-03T12:00:00-03:00"),
  });
  await db.collection("advances").doc("B1").set({
    ...base(carla), type: "bono", amount: 15000, date: "2026-10-06", note: "Bono de asistencia", installments: null,
    createdAt: new Date("2026-10-06T12:00:00-03:00"),
  });
}

// Para las guías de Transportes: dos transportistas contratados y uno propio,
// con vueltas pendientes en el ciclo de demo (una sin tarifa) y una en el de
// Santa Elena (`seedLaborTypes`), que queda suelta para la quincena.
export const DEMO_CARRIERS = [
  {
    id: "K1", alias: "Ríos", name: "Transportes Ríos Ltda.", type: "contracted", defaultRate: 25000,
    vehicles: [{ alias: "Bus 1", plate: "KXTR12", capacity: "40" }, { alias: "Bus 2", plate: "LBPT34", capacity: "40" }],
    bank: { holderRut: "76987650-3", holderName: "Transportes Ríos Ltda.", bankCode: "037", accountType: 0, accountNumber: "61234509", email: "pagos@transportesrios.cl" },
  },
  { id: "K2", alias: "Furgón Norte", name: "Furgones del Norte", type: "contracted", defaultRate: 18000, vehicles: [{ alias: "Van", plate: "JJKL56", capacity: "12" }] },
  { id: "K3", alias: "Camioneta del Fundo", name: "Vehículos del fundo", type: "own", defaultRate: 0, vehicles: [{ alias: "Hilux" }] },
];

export async function seedTransports() {
  const db = getFirestore("hpdatabase");
  const at = new Date("2026-10-04T12:00:00-03:00");
  for (const { id, ...c } of DEMO_CARRIERS) {
    await db.collection("carriers").doc(id).set({ ...c, notes: "", active: true, createdAt: at, updatedAt: at });
  }
  const trip = (id, data) => {
    const qty = data.qty || 1;
    return db.collection("transports").doc(id).set({
      cycleId: DEMO_CYCLE, faenaId: "F1", subfaenaId: "S1", kind: "regular", lugar: "Rengo", destino: "Fundo Los Aromos",
      notes: "", status: "pending", paymentId: null, createdAt: at, updatedAt: at, ...data, qty, amount: qty * data.rate,
    });
  };
  const [d1, d2, d3] = DEMO_DAYS;
  for (const [i, date] of [d1, d2, d3].entries()) {
    await trip(`T${i + 1}`, { carrierId: "K1", vehicleAlias: "Bus 1", date, qty: 2, rate: 25000, personCount: 38 });
  }
  await trip("T4", { carrierId: "K2", vehicleAlias: "Van", date: d1, rate: 18000, personCount: 11 });
  await trip("T5", { carrierId: "K2", vehicleAlias: "Van", date: d2, rate: 18000, personCount: 10 });
  await trip("T6", { carrierId: "K2", vehicleAlias: "Van", date: d3, rate: 0, personCount: 11 });
  await trip("T7", { carrierId: "K3", vehicleAlias: "Hilux", date: d2, rate: 0, personCount: 4, kind: "approach" });
  await trip("T8", {
    carrierId: "K1", vehicleAlias: "Bus 2", date: d2, rate: 25000, personCount: 36,
    cycleId: LABOR_TYPES_CYCLE, faenaId: "F2", subfaenaId: "S2", destino: "Parronal",
  });
}

// Una quincena con los resúmenes de Ríos (sus dos primeras vueltas) y de
// Furgón Norte (las dos con tarifa), para abrirla desde el resumen de un
// transportista. Va después de `seedTransports`.
export async function seedFortnight() {
  const db = getFirestore("hpdatabase");
  const at = new Date("2026-10-10T12:00:00-03:00");
  const [d1, d2, d3] = DEMO_DAYS;
  const summaries = [
    { id: "P1", carrierId: "K1", tripIds: ["T1", "T2"], total: 100000, periodFrom: d1, periodTo: d2 },
    { id: "P2", carrierId: "K2", tripIds: ["T4", "T5"], total: 36000, periodFrom: d1, periodTo: d2 },
  ];
  for (const { id, ...s } of summaries) {
    await db.collection("transportPayments").doc(id).set({
      ...s, groupBy: "day", abonos: [], payrollId: "Q1", status: "pending", notes: "", createdAt: at, updatedAt: at,
    });
    for (const tripId of s.tripIds) await db.collection("transports").doc(tripId).update({ paymentId: id, updatedAt: at });
  }
  await db.collection("transportPayrolls").doc("Q1").set({
    name: "Quincena 1-15 de Octubre", periodFrom: d1, periodTo: d3, paymentIds: ["P1", "P2"], total: 136000,
    status: "pending", notes: "", createdAt: at, updatedAt: at,
  });
}

// Para la guía "Nómina de transporte": un resumen suelto de Ríos, de su vuelta
// al parronal, más nuevo que el que tiene en la quincena. Así su fila de la
// nómina paga dos resúmenes y se puede dejar uno fuera. Va después de
// `seedFortnight`.
export async function seedLooseSummary() {
  const db = getFirestore("hpdatabase");
  const at = new Date("2026-10-11T12:00:00-03:00");
  const day = DEMO_DAYS[1];
  await db.collection("transportPayments").doc("P3").set({
    carrierId: "K1", tripIds: ["T8"], total: 25000, periodFrom: day, periodTo: day, groupBy: "day",
    abonos: [], payrollId: null, status: "pending", notes: "", createdAt: at, updatedAt: at,
  });
  await db.collection("transports").doc("T8").update({ paymentId: "P3", updatedAt: at });
}

// Para la guía "Pagar a los transportistas": vueltas anotadas después de armar
// la quincena. Una de Furgón Norte, que ya tiene su resumen en la quincena, y
// otra de un transportista que no tiene ninguno. Llevan la hora de verdad en
// `updatedAt`, así la puesta al día de la app las trae.
export const LATE_CARRIER = {
  id: "K4", alias: "Buses del Sur", name: "Buses del Sur SpA", type: "contracted", defaultRate: 30000,
  vehicles: [{ alias: "Bus Sur", plate: "PRTS78", capacity: "44" }],
};

export async function seedLateTrips() {
  const db = getFirestore("hpdatabase");
  const now = new Date();
  const { id, ...carrier } = LATE_CARRIER;
  await db.collection("carriers").doc(id).set({ ...carrier, notes: "", active: true, createdAt: now, updatedAt: now });
  const base = {
    cycleId: DEMO_CYCLE, faenaId: "F1", subfaenaId: "S1", kind: "regular", lugar: "Rengo", destino: "Fundo Los Aromos",
    notes: "", status: "pending", paymentId: null, createdAt: now, updatedAt: now, date: DEMO_DAYS[3],
  };
  await db.collection("transports").doc("T9").set({ ...base, carrierId: "K2", vehicleAlias: "Van", qty: 1, rate: 18000, amount: 18000, personCount: 12 });
  await db.collection("transports").doc("T10").set({ ...base, carrierId: "K4", vehicleAlias: "Bus Sur", qty: 1, rate: 30000, amount: 30000, personCount: 41 });
}

// Para la guía del resumen del ciclo: una nota en un día del ciclo de demo,
// que el resumen para pagar muestra en las observaciones.
export async function seedDayNote() {
  const db = getFirestore("hpdatabase");
  await db.collection("cycles").doc(DEMO_CYCLE).update({
    dayNotesByLabor: { L1: { [DEMO_DAYS[1]]: "Llovió en la tarde; se trabajó hasta las 15:00." } },
  });
}

// Para la factura informal del resumen del ciclo: la empresa que cobra.
export async function seedCompany() {
  const { id, ...company } = DEMO_COMPANY;
  await getFirestore("hpdatabase").collection("companies").doc(id).set({ ...company, enabled: true });
}

// Para la guía del resumen del ciclo: la hoja de asistencia de los dos
// primeros días de la labor Principal, ya limpia, en Storage y en el ciclo.
export async function seedCycleFiles() {
  if (!process.env.FIREBASE_STORAGE_EMULATOR_HOST) throw new Error("Las fotos de demo se suben solo al emulador de Storage (falta FIREBASE_STORAGE_EMULATOR_HOST).");
  const { attendanceSheetPhoto } = await import("./demoFiles.mjs");
  const db = getFirestore("hpdatabase");
  const bucket = getStorage().bucket(`${DEMO_PROJECT}.appspot.com`);
  const people = DEMO_WORKERS.filter((w) => !w.notInCycle && !w.monthly);
  const attachments = [];
  for (const [i, date] of DEMO_DAYS.slice(0, 2).entries()) {
    const day = date.split("-").reverse().join("-");
    const file = await attendanceSheetPhoto(`asistencia-${day}.jpg`, {
      title: "Hoja de asistencia",
      subtitle: `Fundo Los Aromos · Cuartel Norte · ${day}`,
      rows: people.map((w, r) => [w.name, r === i + 1 ? "08:15" : "08:00", "15:00"]),
      flat: true,
    });
    const id = `demoFile${i + 1}`;
    const path = `cycles/${DEMO_CYCLE}/${id}-${file.name}`;
    await bucket.file(path).save(file.buffer, { contentType: file.mimeType, resumable: false });
    attachments.push({
      id, name: file.name, path, contentType: file.mimeType, size: file.buffer.length,
      uploadedAt: `${date}T18:30:00.000Z`, uploadedBy: "demo", uploadedByName: "Patricia Soto", laborId: "L1", date,
    });
  }
  await db.collection("cycles").doc(DEMO_CYCLE).update({ attachments });
}

// Para la guía de Trabajadores: los datos personales de Ana, Bruno cobra en la
// cuenta de otra persona con su nombre anotado y Elena en la de otra sin él.
export async function seedWorkerDetails() {
  const db = getFirestore("hpdatabase");
  const [ana, bruno, , , elena] = DEMO_WORKERS;
  await db.collection("worker").doc(ana.id).update({
    email: "ana.perez@correo.test", address: "Los Aromos 1234, Villa El Sol", commune: "Rengo", nationality: "Chilena",
    maritalStatus: "single", birthDate: "1990-04-12", pensionFund: "Modelo", healthInsurance: "Fonasa",
  });
  const rosa = rut(14567892);
  await db.collection("worker").doc(bruno.id).update({ bankDetails: [rosa, "14567892", 3, "012"], paymentName: "Rosa Mella Díaz" });
  const other = rut(13456781);
  await db.collection("worker").doc(elena.id).update({ bankDetails: [other, "13456781", 3, "012"] });
}

// Para la guía de Trabajadores: Ana lidera GRUPO NORTE y Carla cobra en su
// cuenta.
export async function seedLeaderAccount() {
  const db = getFirestore("hpdatabase");
  const [ana, , carla] = DEMO_WORKERS;
  await db.collection("worker").doc(ana.id).update({ leadsGroup: "GRUPO NORTE" });
  await db.collection("worker").doc(carla.id).update({ bankDetails: [ana.rut, String(ana.num), 3, "012"], paymentName: ana.name });
}

// Para la guía de contratos: dos empleadores y dos mandantes, Ana y Bruno con
// contrato, Carla y Diego a honorarios (Carla con la dirección que pide la
// boleta), un día de Ana, Carla y Diego en otra faena (Viña Los Robles), y el
// contrato de Gloria terminado en septiembre con el finiquito solicitado.
export const DEMO_EMPLOYERS = [
  { id: "E1", name: "Agrícola Los Aromos SpA", rut: rut(76543218) },
  { id: "E2", name: "Servicios del Valle Ltda.", rut: rut(77654329) },
];

export const DEMO_PRINCIPALS = [
  { id: "M1", name: "Frutícola Cerro Verde S.A.", rut: rut(96812345) },
  { id: "M2", name: "Exportadora Las Brisas SpA", rut: rut(76987612) },
];

export async function seedEmployments() {
  const db = getFirestore("hpdatabase");
  for (const e of DEMO_EMPLOYERS) {
    await db.collection("employers").doc(e.id).set({ name: e.name, rut: e.rut, enabled: true, createdAt: new Date("2026-08-01") });
  }
  for (const m of DEMO_PRINCIPALS) {
    await db.collection("principals").doc(m.id).set({ name: m.name, rut: m.rut, enabled: true, createdAt: new Date("2026-08-01") });
  }
  const [ana, bruno, carla, diego, , , gloria] = DEMO_WORKERS;
  const period = (id, w, data) => db.collection("employments").doc(id).set({
    workerId: w.id, workerRut: w.rut, workerName: w.name, employerId: "E1", endDate: "", endReason: null,
    settlementStatus: null, notes: "", createdAt: new Date("2026-09-01T12:00:00-03:00"), updatedAt: new Date("2026-09-01T12:00:00-03:00"), ...data,
  });
  await period("P1", ana, { type: "contract", principalId: "M1", startDate: "2026-09-01" });
  await period("P2", bruno, { type: "contract", principalId: "M2", startDate: "2026-09-01" });
  await period("P3", carla, { type: "fees", principalId: "M1", startDate: "2026-09-15" });
  await period("P4", diego, { type: "fees", startDate: "2026-09-15" });
  await period("P5", gloria, {
    type: "contract", principalId: "M1", startDate: "2026-03-02", endDate: "2026-09-30", endReason: "jobEnd",
    settlementStatus: "requested", settlementRequestedAt: "2026-10-02",
  });
  await db.collection("worker").doc(carla.id).update({ address: "Pasaje Las Rosas 45", commune: "Requínoa" });

  await db.collection("faenas").doc("F3").set({ name: "Viña Los Robles", createdAt: new Date("2026-09-01") });
  await db.collection("subfaenas").doc("S3").set({ name: "Cuartel Sur", faenaId: "F3", createdAt: new Date("2026-09-01") });
  const robles = [ana, carla, diego];
  await db.collection("cycles").doc("C3").set({
    label: "Viña Los Robles/Cuartel Sur/Ciclo 1", faenaId: "F3", subfaenaId: "S3", status: "closed",
    startDate: "2026-10-08", days: ["2026-10-08"],
    labors: [{ id: "L1", name: "Principal", type: "main", workers: robles.map((w) => ({ rut: w.rut, id: w.id, name: w.name })) }],
    dayPrices: { L1: { "2026-10-08": { "0_0": { price: 35000, mode: "unit" } } } },
    dayNotesByLabor: {}, createdAt: new Date("2026-10-07"),
  });
  for (const w of robles) {
    await db.collection("workdays").doc(`C3__L1__${w.rut}__2026-10-08`).set({
      cycleId: "C3", laborId: "L1", workerRut: w.rut, workerId: w.id, date: "2026-10-08", payrollId: null, amount: 35000, qty: 1,
    });
  }
}

// Para la guía de fichas de ingreso: los empleadores y los mandantes, con la
// dirección y la comuna que pide el contrato.
export async function seedHiringParties() {
  const db = getFirestore("hpdatabase");
  for (const e of DEMO_EMPLOYERS) {
    await db.collection("employers").doc(e.id).set({ name: e.name, rut: e.rut, enabled: true, createdAt: new Date("2026-08-01") });
  }
  const addresses = { M1: ["Camino Los Olivos 1500", "Rengo"], M2: ["Avenida del Valle 820", "San Fernando"] };
  for (const m of DEMO_PRINCIPALS) {
    const [address, commune] = addresses[m.id];
    await db.collection("principals").doc(m.id).set({ name: m.name, rut: m.rut, address, commune, enabled: true, createdAt: new Date("2026-08-01") });
  }
}

// Una contratación de Agrícola Los Aromos para Frutícola Cerro Verde, con el
// link de una supervisora, como las crea la pantalla.
export async function seedHiring() {
  const db = getFirestore("hpdatabase");
  const at = new Date("2026-10-09T08:00:00-03:00");
  await db.collection("hirings").doc("H1").set({
    employerId: "E1", principalId: "M1", signDate: "2026-10-12", startDate: "2026-10-13", endDate: "2027-01-31",
    jobTitle: "Cosechero de cerezas", workType: "Cosecha de temporada", expectedCount: 20, status: "open", notes: "",
    createdAt: at, updatedAt: at,
  });
  await db.collection("onboardingLinks").doc("demoLinkToken").set({
    hiringId: "H1", supervisorName: "Patricia Soto", maxUses: 22, usedCount: 0, expiresOn: "2026-10-20", revoked: false, createdAt: at, updatedAt: at,
  });
}

// Las fichas de ingreso que llegan por el primer link: una persona nueva, un
// menor de edad y Diego Muñoz, que ya tiene ficha, con otra dirección y su
// teléfono. Las fotos del carnet son una tarjeta gris que dice de qué lado es.
export const DEMO_ONBOARDING = [
  {
    rut: rut(22456783), name: "Marcela Fuentes Rojas", sex: "female", nationality: "Chilena", birthDate: "1994-06-21", maritalStatus: "married",
    address: "Las Acacias 77", commune: "Rengo", email: "marcela.fuentes@correo.test", phone: "+56 9 5555 0101",
    pensionFund: "Habitat", healthInsurance: "Fonasa", bankDetails: [rut(22456783), "22456783", 3, "012"], paymentName: "",
  },
  {
    rut: rut(23567894), name: "Tomás Vergara Lillo", sex: "male", nationality: "Chilena", birthDate: "2009-11-02", maritalStatus: "single",
    address: "Pasaje El Roble 12", commune: "Malloa", email: "", phone: "+56 9 5555 0102",
    pensionFund: "", healthInsurance: "Fonasa", bankDetails: [rut(23567894), "23567894", 3, "012"], paymentName: "",
  },
  {
    rut: DEMO_WORKERS[3].rut, name: "Diego Muñoz Vera", sex: "male", nationality: "Chilena", birthDate: "1988-02-14", maritalStatus: "single",
    address: "Los Maitenes 340", commune: "Requínoa", email: "", phone: "+56 9 5555 0103",
    pensionFund: "Modelo", healthInsurance: "Fonasa", bankDetails: [DEMO_WORKERS[3].rut, "18567894", 3, "012"], paymentName: "",
  },
];

function idCardSvg(name, side) {
  const xml = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" font-family="Arial, Helvetica, sans-serif">
    <rect width="640" height="400" fill="#d1d5db"/>
    <rect x="30" y="30" width="580" height="340" rx="24" fill="#f3f4f6" stroke="#9ca3af" stroke-width="3"/>
    <text x="320" y="150" font-size="34" text-anchor="middle" fill="#374151" font-weight="bold">Carnet de demo</text>
    <text x="320" y="210" font-size="30" text-anchor="middle" fill="#4b5563">${side}</text>
    <text x="320" y="280" font-size="26" text-anchor="middle" fill="#6b7280">${xml(name)}</text>
  </svg>`;
}

export async function seedOnboardingForms() {
  if (!process.env.FIREBASE_STORAGE_EMULATOR_HOST) throw new Error("Las fotos de demo se suben solo al emulador de Storage (falta FIREBASE_STORAGE_EMULATOR_HOST).");
  const sharp = (await import("sharp")).default;
  const db = getFirestore("hpdatabase");
  const bucket = getStorage().bucket(`${DEMO_PROJECT}.appspot.com`);
  const [link] = (await db.collection("onboardingLinks").get()).docs;
  const { hiringId } = link.data();
  for (const [i, person] of DEMO_ONBOARDING.entries()) {
    const ref = db.collection("onboardingForms").doc();
    const at = Timestamp.fromDate(new Date(`2026-10-09T${String(8 + i).padStart(2, "0")}:20:00-03:00`));
    const idPhotos = {};
    for (const [side, label] of [["front", "Frente"], ["back", "Reverso"]]) {
      const path = `onboardingForms/${ref.id}/${side}`;
      const jpeg = await sharp(Buffer.from(idCardSvg(person.name, label))).jpeg({ quality: 85 }).toBuffer();
      await bucket.file(path).save(jpeg, { contentType: "image/jpeg", resumable: false });
      idPhotos[side] = path;
    }
    await ref.set({ ...person, linkId: link.id, hiringId, idPhotos, consentAt: at, editKeyHash: "demo", status: "pending", submittedAt: at, updatedAt: at });
  }
  await link.ref.update({ usedCount: DEMO_ONBOARDING.length, updatedAt: FieldValue.serverTimestamp() });
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, "/")}`) {
  await seedDemo();
  console.log("datos de la ayuda sembrados");
  process.exit(0);
}

// Para la guía de Facturación: una empresa, dos centros de costo, las ventas y
// compras de octubre (una factura con abono, una solo neto, una que anula una
// nota de crédito y un combustible) y algunas de agosto y septiembre para el
// resumen del año.
export const DEMO_COMPANY = { id: "E1", rut: rut(76543210), razonSocial: "Servicios Agrícolas Demo SpA", alias: "Agrícola Demo" };

export async function seedBilling() {
  const db = getFirestore("hpdatabase");
  const at = new Date("2026-10-08T12:00:00-03:00");
  const { id: companyId, ...company } = DEMO_COMPANY;
  await db.collection("companies").doc(companyId).set({ ...company, enabled: true });
  await db.collection("costCenters").doc("CC1").set({ label: "Arriendo", emoji: "🏠" });
  await db.collection("costCenters").doc("CC2").set({ label: "Mantención", emoji: "🔧" });
  await db.collection("informalExpenses").doc("G1").set({
    costCenterId: "CC2", companyId, date: "2026-10-04", amount: 45000, detail: "Soldadura del portón",
  });

  const sale = (tipo, folio, client, date, neto, extra = {}) => {
    const iva = Math.round(neto * 0.19);
    return db.collection("dteDocuments").doc(`${companyId}_V_${tipo}_${folio}`).set({
      companyId, companyAlias: company.alias, kind: "venta", tipo, tipoLabel: tipo === 61 ? "Nota de Crédito Electrónica" : "Factura Electrónica",
      folio, fechaEmision: date, periodo: date.slice(0, 7),
      rutEmisor: company.rut, razonSocialEmisor: company.razonSocial,
      rutReceptor: rut(client.num), razonSocialReceptor: client.name,
      exento: 0, neto, iva, otrosImpuestos: 0, total: neto + iva,
      source: "sii_import", sourceFile: `RCV_VENTA_${date.slice(0, 7)}.csv`, importedAt: at, updatedAt: at,
      paymentStatus: "unpaid", payments: [], amountPaid: 0, notes: "", ...extra,
    });
  };
  const purchase = (folio, supplier, date, neto, extra = {}) => {
    const iva = Math.round(neto * 0.19);
    const other = extra.otrosImpuestos || 0;
    return db.collection("dteDocuments").doc(`${companyId}_C_${supplier.num}_33_${folio}`).set({
      companyId, companyAlias: company.alias, kind: "compra", tipo: 33, tipoLabel: "Factura Electrónica",
      folio, fechaEmision: date, periodo: date.slice(0, 7),
      rutEmisor: rut(supplier.num), razonSocialEmisor: supplier.name,
      rutReceptor: company.rut, razonSocialReceptor: company.razonSocial,
      exento: 0, neto, iva, otrosImpuestos: other, total: neto + iva + other,
      source: "sii_import", sourceFile: `RCV_COMPRA_${date.slice(0, 7)}.csv`, importedAt: at, updatedAt: at,
      paymentStatus: "unpaid", payments: [], amountPaid: 0, ...extra,
    });
  };

  const cerroVerde = { num: 96123450, name: "Frutícola Cerro Verde S.A." };
  const brisas = { num: 77234561, name: "Exportadora Las Brisas SpA" };
  const sanPedro = { num: 78345672, name: "Agrícola San Pedro Ltda." };
  const roble = { num: 79456783, name: "Comercial El Roble SpA" };
  await sale(33, 1201, cerroVerde, "2026-10-03", 2000000);
  await sale(33, 1202, brisas, "2026-10-06", 1500000, {
    payments: [{ id: "p1", date: "2026-10-08", kind: "abono", amount: 800000, notes: "Transferencia", recordedAt: "2026-10-08T12:00:00.000Z" }],
    amountPaid: 800000,
  });
  await sale(33, 1203, sanPedro, "2026-10-07", 900000, { paymentStatus: "net_only" });
  await sale(33, 1204, roble, "2026-10-07", 300000);
  await sale(61, 46, roble, "2026-10-08", 300000);
  await sale(33, 1190, cerroVerde, "2026-09-15", 2400000, { paymentStatus: "paid" });
  await sale(33, 1185, brisas, "2026-08-20", 1800000, { paymentStatus: "paid" });

  const fuel = { num: 96654320, name: "Combustibles del Valle S.A." };
  const olmos = { num: 76765431, name: "Inmobiliaria Los Olmos Ltda." };
  const parts = { num: 77876542, name: "Repuestos Agrícolas Sur SpA" };
  await purchase(88123, fuel, "2026-10-02", 400000, { otrosImpuestos: 52000, otroImpuestoCodigo: 28, otroImpuestoCategory: "combustible" });
  await purchase(5501, olmos, "2026-10-01", 600000, { costCenterId: "CC1" });
  await purchase(3307, parts, "2026-10-05", 250000, { costCenterId: "CC2" });
  await purchase(5487, olmos, "2026-09-01", 600000, { costCenterId: "CC1" });
  await purchase(87410, fuel, "2026-09-12", 380000, { otrosImpuestos: 49000, otroImpuestoCodigo: 28, otroImpuestoCategory: "combustible" });
  await purchase(5470, olmos, "2026-08-01", 600000, { costCenterId: "CC1" });
}

// Una segunda empresa, para la pestaña Pendientes de Facturación.
export const DEMO_COMPANY_2 = { id: "E2", rut: rut(76987650), razonSocial: "Transportes Agrícolas Demo SpA", alias: "Transportes Demo" };

// Para la pestaña Pendientes, sobre `seedBilling`: la segunda empresa le
// factura a dos clientes de la primera, y Agrícola San Pedro tiene IVA
// retenido en septiembre (de las dos empresas) y en octubre.
export async function seedBillingPending() {
  const db = getFirestore("hpdatabase");
  const at = new Date("2026-10-08T12:00:00-03:00");
  const { id: companyId2, ...company2 } = DEMO_COMPANY_2;
  await db.collection("companies").doc(companyId2).set({ ...company2, enabled: true });
  const sale = (company, companyId, folio, client, date, neto, extra = {}) => {
    const iva = Math.round(neto * 0.19);
    return db.collection("dteDocuments").doc(`${companyId}_V_33_${folio}`).set({
      companyId, companyAlias: company.alias, kind: "venta", tipo: 33, tipoLabel: "Factura Electrónica",
      folio, fechaEmision: date, periodo: date.slice(0, 7),
      rutEmisor: company.rut, razonSocialEmisor: company.razonSocial,
      rutReceptor: rut(client.num), razonSocialReceptor: client.name,
      exento: 0, neto, iva, otrosImpuestos: 0, total: neto + iva,
      source: "sii_import", sourceFile: `RCV_VENTA_${date.slice(0, 7)}.csv`, importedAt: at, updatedAt: at,
      paymentStatus: "unpaid", payments: [], amountPaid: 0, notes: "", ...extra,
    });
  };
  const { id: companyId, ...company } = DEMO_COMPANY;
  const cerroVerde = { num: 96123450, name: "Frutícola Cerro Verde S.A." };
  const sanPedro = { num: 78345672, name: "Agrícola San Pedro Ltda." };
  await sale(company2, companyId2, 313, cerroVerde, "2026-10-05", 800000);
  await sale(company, companyId, 1195, sanPedro, "2026-09-18", 700000, { paymentStatus: "net_only" });
  await sale(company2, companyId2, 310, sanPedro, "2026-09-25", 500000, { paymentStatus: "net_only" });
}

// Para la sección de facturas informales de Pendientes, sobre `seedDemo`,
// `seedLaborTypes` y `seedBilling`: el cobro del ciclo de Los Aromos, con un
// abono, y uno de Santa Elena sin ciclo, a un cliente sin RUT.
export async function seedInformalInvoices() {
  const db = getFirestore("hpdatabase");
  const at = new Date("2026-10-09T12:00:00-03:00");
  const base = { companyId: DEMO_COMPANY.id, paymentStatus: "unpaid", payments: [], amountPaid: 0, createdAt: at, updatedAt: at };
  await db.collection("informalInvoices").doc("I1").set({
    ...base, jobId: "F1", subjobId: "S1", cycleId: DEMO_CYCLE, clientRut: rut(77543218), clientName: "Agrícola Los Aromos Ltda.",
    date: "2026-10-09", amount: 850000, detail: "Cobro Ciclo 1",
    payments: [{ id: "p1", date: "2026-10-10", kind: "abono", amount: 300000, notes: "Transferencia", recordedAt: "2026-10-10T12:00:00.000Z" }],
    amountPaid: 300000,
  });
  await db.collection("informalInvoices").doc("I2").set({
    ...base, jobId: "F2", subjobId: null, cycleId: null, clientRut: "", clientName: "Pedro Soto",
    date: "2026-10-06", amount: 120000, detail: "Arriendo del tractor",
  });
}

// Para la guía de Cheques y pagos: un cheque emitido y uno recibido, un pago
// vencido, otro aplazado, un crédito de doce cuotas con dos pagadas y una
// deuda personal con un abono.
export async function seedCommitments() {
  const db = getFirestore("hpdatabase");
  const at = new Date("2026-10-08T12:00:00-03:00");
  const { id: companyId, ...company } = DEMO_COMPANY;
  await db.collection("companies").doc(companyId).set({ ...company, enabled: true });
  const base = {
    concept: "", notes: "", bank: "", chequeNumber: "", companyId, status: "pending", paidAt: "", extra: 0,
    seriesId: null, installment: null, createdAt: at, updatedAt: at,
  };
  const put = (id, data) => db.collection("commitments").doc(id).set({ ...base, ...data });

  await put("A1", { kind: "chequeIssued", counterparty: "Inmobiliaria Los Olmos Ltda.", concept: "Arriendo de octubre", dueDate: "2026-10-12", issueDate: "2026-10-01", amount: 714000, bank: "012", chequeNumber: "004512" });
  await put("A2", { kind: "payment", counterparty: "Combustibles del Valle S.A.", concept: "Petróleo de septiembre", dueDate: "2026-10-06", amount: 481000 });
  await put("A3", { kind: "chequeReceived", counterparty: "Frutícola Cerro Verde S.A.", concept: "Factura 1190", dueDate: "2026-10-20", amount: 2856000, bank: "001", chequeNumber: "118733" });
  await put("A4", { kind: "payment", counterparty: "Repuestos Agrícolas Sur SpA", concept: "Repuestos del tractor", dueDate: "2026-09-30", amount: 297500, status: "postponed" });
  await put("A5", {
    kind: "personalDebt", counterparty: "Mario Fuentes", concept: "Préstamo para la cosecha", dueDate: "2026-10-25", amount: 300000, vat: "none",
    partialPayments: [{ id: "pp1", date: "2026-10-05", amount: 100000, notes: "Efectivo", createdAt: "2026-10-05T12:00:00.000Z", createdBy: null }],
  });

  await db.collection("commitmentSeries").doc("SR1").set({
    kind: "installment", counterparty: "Banco del Estado", concept: "Crédito del tractor", notes: "", amount: 350000, vat: "none", companyId,
    frequency: "monthly", firstDate: "2026-08-15", count: 12, active: true, createdAt: at, updatedAt: at,
  });
  for (let n = 1; n <= 12; n++) {
    const month = 7 + n;
    const dueDate = `${2026 + Math.floor((month - 1) / 12)}-${String(((month - 1) % 12) + 1).padStart(2, "0")}-15`;
    const paid = n <= 2;
    await put(`SR1_${dueDate}`, {
      kind: "installment", counterparty: "Banco del Estado", concept: "Crédito del tractor", dueDate, amount: 350000, vat: "none",
      seriesId: "SR1", installment: { n, of: 12 }, status: paid ? "paid" : "pending", paidAt: paid ? dueDate : "",
    });
  }
}

// Para la guía de Cosecha QR (después de `seedLaborTypes`): el prefijo SE
// apuntado a la cosecha de Santa Elena, otro sin apuntar, un QR para cada
// cosechero y los pesajes del 7 de octubre, también de Elena, que todavía no
// está en la labor.
export async function seedHarvestQr() {
  const db = getFirestore("hpdatabase");
  const at = new Date("2026-10-07T18:00:00-03:00");
  const pickers = [...DEMO_WORKERS.slice(0, 4), DEMO_WORKERS[4]];
  const padron = {};
  for (const [i, w] of pickers.entries()) {
    const code = `SE-${101 + i}`;
    padron[code] = { rut: w.id, name: w.name };
    await db.collection("worker").doc(w.id).update({ idQr: [code] });
  }
  await db.collection("qrPrefixes").doc("SE").set({
    label: "SE — Santa Elena", faenaId: "F2", cycleId: LABOR_TYPES_CYCLE, laborId: "L2", active: true, padron, createdAt: at, updatedAt: at,
  });
  await db.collection("qrPrefixes").doc("LA").set({
    label: "LA — Los Aromos", faenaId: "F1", cycleId: null, laborId: null, active: false, padron: {}, createdAt: at, updatedAt: at,
  });

  const batch = db.batch();
  pickers.forEach((w, i) => {
    [9.4, 10.1, 8.7].forEach((kilos, j) => {
      batch.set(db.collection("harvestWeights").doc(`W${i}${j}`), {
        prefix: "SE", rut: w.id, dateKey: "2026-10-07", amount: Math.round((kilos + i * 0.6) * 10) / 10,
        weightProcess: 0, weightType: 1, idQr: `SE-${101 + i}`, supervisor: "Marta", dateInsert: Timestamp.fromDate(new Date(at.getTime() + (i * 3 + j) * 60000)),
      });
    });
  });
  await batch.commit();
}

// Para el Dashboard: tres nóminas ya pagadas (agosto, septiembre y octubre),
// solo con los totales que lee el tablero.
export async function seedPayrollHistory() {
  const db = getFirestore("hpdatabase");
  const payrolls = [
    { id: "N1", name: "Nómina 1-15 de agosto", paidAt: "2026-08-20", bankTotal: 3150000, cashTotal: 420000, advanceTotal: 150000, workerCount: 6 },
    { id: "N2", name: "Nómina 1-15 de septiembre", paidAt: "2026-09-19", bankTotal: 3480000, cashTotal: 390000, advanceTotal: 90000, workerCount: 6 },
    { id: "N3", name: "Nómina 16-30 de septiembre", paidAt: "2026-10-03", bankTotal: 2960000, cashTotal: 510000, advanceTotal: 120000, workerCount: 6 },
  ];
  for (const { id, ...p } of payrolls) {
    const at = new Date(`${p.paidAt}T12:00:00-03:00`);
    await db.collection("payrolls").doc(id).set({
      ...p, total: p.bankTotal + p.cashTotal, status: "paid", bankPaidAt: p.paidAt, cycleIds: [], cycleLabels: [],
      createdAt: Timestamp.fromDate(at), updatedAt: Timestamp.fromDate(at),
    });
  }
}

// Para la guía de Agenda y Cuentas, Libro de Precios y Links útiles: dos
// fichas con cuentas, unos contactos de la agenda, dos entradas del libro y
// tres links.
export async function seedInfoAndLinks() {
  const db = getFirestore("hpdatabase");
  const at = new Date("2026-10-01T12:00:00-03:00");
  await db.collection("contactCards").doc("K1").set({
    type: "empresa", name: "Transportes Ríos Ltda.", rut: rut(76987650), includeRut: true, phone: "+56912345601",
    email: "pagos@transportesrios.cl", address: "Camino a Rengo 1200", giro: "Transporte de pasajeros", note: "", favorite: true,
    accounts: [{ id: "a1", label: "Cuenta corriente", titular: "Transportes Ríos Ltda.", rutTitular: rut(76987650), bankCode: "037", accountType: 0, accountNumber: "61234509", email: "pagos@transportesrios.cl" }],
  });
  await db.collection("contactCards").doc("K2").set({
    type: "persona", name: "Mario Fuentes", rut: rut(12345678), includeRut: true, phone: "+56987654321", email: "", address: "",
    giro: "", note: "Préstamo para la cosecha", favorite: false,
    accounts: [{ id: "a1", label: "Cuenta RUT", titular: "Mario Fuentes", rutTitular: rut(12345678), bankCode: "012", accountType: 3, accountNumber: "12345678", email: "" }],
  });

  const contacts = [
    { name: "Carolina Muñoz", company: "Frutícola Cerro Verde S.A.", contactType: "client", department: "Operaciones", role: "Jefa de campo", phones: [{ number: "+56911112222", label: "Móvil" }], emails: ["cmunoz@cerroverde.cl"] },
    { name: "Pedro Ríos", company: "Transportes Ríos Ltda.", contactType: "carrier", department: "", role: "Dueño", phones: [{ number: "+56912345601", label: "Móvil" }], emails: [] },
    { name: "Mesa central", company: "Exportadora Las Brisas SpA", contactType: "client", department: "Administración", role: "", phones: [{ number: "+56722345678", label: "Oficina" }], emails: ["contacto@lasbrisas.cl"] },
    { name: "Luis Soto", company: "Repuestos Agrícolas Sur SpA", contactType: "supplier", department: "Ventas", role: "Vendedor", phones: [{ number: "+56933334444", label: "Móvil" }], emails: ["lsoto@repuestossur.cl"] },
  ];
  for (const [i, c] of contacts.entries()) {
    await db.collection("phoneContacts").doc(`P${i + 1}`).set({
      otherNames: [], companyRut: "", notes: "", sources: ["sheet"], createdAt: at, updatedAt: at, ...c,
    });
  }

  await db.collection("priceBookEntries").doc("B1").set({
    faenaId: "F1", faenaLabel: "Fundo Los Aromos", labor: "Cosecha",
    prices: [{ unit: "Kilo", label: "Exportación", payPrice: 350, chargePrice: 480, hasOvertime: false }],
    transportIncluded: true, transportWhere: null, transportCost: null, dateFrom: "2026-01-05", dateTo: null, periodNote: "Temporada 2025-2026", notes: null,
  });
  await db.collection("priceBookEntries").doc("B2").set({
    faenaId: null, faenaLabel: "Fundo Los Alerces — 2025", labor: "Poda",
    prices: [{ unit: "Jornada", label: "", payPrice: 30000, chargePrice: 42000, hasOvertime: true, overtimePayPrice: 4800, overtimeChargePrice: 6500 }],
    transportIncluded: false, transportWhere: "Rengo → Fundo Los Alerces", transportCost: 25000, dateFrom: "2025-06-01", dateTo: "2025-08-31", periodNote: "Invierno 2025", notes: null,
  });
  await db.collection("priceBookConfig").doc("main").set({ units: ["Kilo", "Jornada"], hiddenFaenaIds: [] });

  const links = [
    { text: "SII — Registro de Compras y Ventas", url: "https://www4.sii.cl/consdcvinternetui/" },
    { text: "Previred", url: "https://www.previred.com/" },
    { text: "Banco de Chile — Empresas", url: "https://portalempresas.bancochile.cl/" },
  ];
  for (const [i, l] of links.entries()) await db.collection("interestLinks").doc(`L${i + 1}`).set({ ...l, order: i });
}

// Para la guía de Administración: dos cuentas más (una suspendida) y los
// cambios de una mañana en la auditoría.
export async function seedAdmin() {
  const db = getFirestore("hpdatabase");
  const { uid } = await getAuth().getUserByEmail(DEMO_USER.email);
  const ts = (time) => Timestamp.fromDate(new Date(`2026-10-09T${time}:00-03:00`));
  await db.collection("users").doc("U2").set({
    role: "user",
    email: "secretaria@terra.test",
    alias: "Paula",
    lastSeenAt: ts("09:12"),
    browsers: {
      "demo-pc": { browser: "Chrome", browserVersion: "131", os: "Windows", kind: "computer", model: "", installed: false, appVersion: "v1.4.80", firstSeenAt: ts("08:00"), lastSeenAt: ts("09:12") },
      "demo-phone": { browser: "Chrome", browserVersion: "131", os: "Android", kind: "phone", model: "SM-A566B", installed: true, appVersion: "v1.4.80", firstSeenAt: ts("07:30"), lastSeenAt: ts("07:45") },
      "demo-old": { browser: "Safari", browserVersion: "17", os: "iOS", kind: "phone", model: "", installed: false, appVersion: "v1.4.20", lastSeenAt: Timestamp.fromDate(new Date("2026-08-20T18:00:00-03:00")) },
    },
  });
  await db.collection("users").doc("U3").set({ role: "user", email: "bodega@terra.test", alias: "Jorge", disabled: true, lastSeenAt: Timestamp.fromDate(new Date("2026-09-12T17:40:00-03:00")) });

  const [ana, bruno] = DEMO_WORKERS;
  const logs = [
    { uid: "U2", email: "secretaria@terra.test", action: "update", entity: "worker", entityId: ana.id, changes: { email: { from: "", to: "ana.perez@correo.cl" } }, meta: { workerRut: ana.rut }, timestamp: ts("08:41") },
    { uid: "U2", email: "secretaria@terra.test", action: "create", entity: "advance", entityId: "AD1", after: { type: "anticipo", workerRut: bruno.rut, amount: 50000, status: "pending" }, meta: { workerRut: bruno.rut }, timestamp: ts("08:47") },
    { uid: "U2", email: "secretaria@terra.test", action: "update", entity: "workday", entityId: `${DEMO_CYCLE}__L1__${bruno.rut}__2026-10-08`, changes: { amount: { from: 0, to: 30000 } }, meta: { workerRut: bruno.rut, cycleId: DEMO_CYCLE }, timestamp: ts("08:55") },
    { uid, email: DEMO_USER.email, action: "update", entity: "cycle", entityId: DEMO_CYCLE, changes: { days: { from: ["2026-10-05"], to: ["2026-10-05", "2026-10-06"] } }, meta: {}, timestamp: ts("10:05") },
  ];
  for (const [i, l] of logs.entries()) await db.collection("logs").doc(`LG${i + 1}`).set(l);
}

// Para importar la cosecha de la empresa (guía de la grilla del ciclo): un
// ciclo de cerezas con su labor de cosecha, los precios de capacho y totem, y
// esos envases en el catálogo. El archivo es `demoHarvestFile`.
export const HARVEST_CYCLE = "C4";

export async function seedHarvestImport() {
  const db = getFirestore("hpdatabase");
  await db.collection("catalogs").doc("qualities").set({ entries: [{ value: 0, label: "Exportación" }, { value: 1, label: "IQF" }] });
  await db.collection("catalogs").doc("containers").set({
    entries: [{ value: 0, label: "kilo" }, { value: 1, label: "bandeja" }, { value: 2, label: "capacho" }, { value: 4, label: "totem" }],
  });
  const prices = { "0_2": { price: 900, mode: "unit" }, "0_4": { price: 1800, mode: "unit" } };
  await db.collection("cycles").doc(HARVEST_CYCLE).set({
    label: "Fundo Los Aromos/Cuartel Norte/Cerezas",
    faenaId: "F1",
    subfaenaId: "S1",
    status: "open",
    startDate: "2026-10-05",
    days: ["2026-10-05"],
    labors: [{ id: "L1", name: "Cosecha", type: "cosecha", workers: [] }],
    dayPrices: { L1: { "2026-10-05": prices, "2026-10-06": prices } },
    dayNotesByLabor: {},
    createdAt: new Date("2026-10-04"),
  });
}

// El JSON que entrega la empresa, como lo genera el script de las planillas:
// dos días de cerezas en capacho y totem, de dos contratistas. Ana, Bruno y
// Carla calzan; Felipe viene con otro RUT; el RUT de Gloria viene con otro
// nombre, y Pedro no tiene ficha. Ana saca los dos pisos el 06-10, uno por
// envase.
export function demoHarvestFile() {
  const [ana, bruno, carla, , , felipe, gloria] = DEMO_WORKERS;
  const own = "CONTRATISTA DEMO SPA";
  const row = (r, nombre, fecha, envase, cajas, contratista = own) => ({
    rut: r, nombre, contratista, hoja: "Hoja1", fecha, campo: "Los Aromos", especie: "CEREZOS", calidad: "EXP",
    envase, kilos: cajas * (envase === "TOTEM CZ" ? 10 : 4.5), cajas, precio_empresa: envase === "TOTEM CZ" ? 2200 : 1100,
  });
  const floor = (r, nombre, fecha, envase, monto) => ({
    rut: r, nombre, fecha, monto, por: "envase", grupo: envase, regla: `${envase} ${fecha.slice(8)}-${fecha.slice(5, 7)}: más de 9 cajas`,
  });
  return {
    formato: "harvestLaguada",
    version: 1,
    nota: "Datos inventados para la ayuda.",
    archivo: "CHANGA CEREZAS 5 A 6 OCTUBRE.xlsx",
    generado: "09-10-2026 10:00",
    semana: "2026-S41",
    estado: "OK",
    periodo: { desde: "2026-10-05", hasta: "2026-10-06" },
    unidad_pago: "caja",
    totales: {},
    cosechas: [{ hoja: "Hoja1", especies: ["CEREZOS"], filas: 9, desde: "2026-10-05", hasta: "2026-10-06", calibrada: true }],
    produccion: [
      row(ana.rut, "ANA PEREZ SOTO", "2026-10-05", "CAPACHO CZ", 12),
      row(ana.rut, "ANA PEREZ SOTO", "2026-10-06", "CAPACHO CZ", 14),
      row(ana.rut, "ANA PEREZ SOTO", "2026-10-06", "TOTEM CZ", 11),
      row(bruno.rut, "BRUNO DIAZ MELLA", "2026-10-05", "CAPACHO CZ", 8),
      row(bruno.rut, "BRUNO DIAZ MELLA", "2026-10-06", "CAPACHO CZ", 13),
      row(carla.rut, "CARLA ROJAS FUENTES", "2026-10-06", "TOTEM CZ", 6),
      row(rut(23456781), "FELIPE TORRES LAGOS", "2026-10-05", "CAPACHO CZ", 9),
      row(gloria.rut, "MIGUEL TAPIA ROJAS", "2026-10-06", "CAPACHO CZ", 7),
      row(rut(24567892), "PEDRO SALAS VERA", "2026-10-06", "CAPACHO CZ", 10),
      row(rut(25678903), "LUIS CAMPOS ORTIZ", "2026-10-06", "CAPACHO CZ", 11, "OTRO CONTRATISTA LTDA"),
    ],
    pisos: [
      floor(ana.rut, "ANA PEREZ SOTO", "2026-10-05", "CAPACHO CZ", 15000),
      floor(ana.rut, "ANA PEREZ SOTO", "2026-10-06", "CAPACHO CZ", 15000),
      floor(ana.rut, "ANA PEREZ SOTO", "2026-10-06", "TOTEM CZ", 20000),
      floor(bruno.rut, "BRUNO DIAZ MELLA", "2026-10-06", "CAPACHO CZ", 15000),
      floor(rut(24567892), "PEDRO SALAS VERA", "2026-10-06", "CAPACHO CZ", 15000),
    ],
    advertencias: ["Trabajadores con más de un piso el mismo día, porque la regla cuenta cada envase por separado: 06-10-2026: 1 (ANA PEREZ SOTO). Revisa si corresponde."],
  };
}
