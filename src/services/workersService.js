import { doc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase";
import { workersService, workdaysService } from "./index";
import { commitInChunks } from "./batchWrites";
import { logAction } from "./logger";
import { advancesService } from "./advancesService";
import { listEmployments } from "./employmentsService";
import { listCycles } from "./jobLists";
import { createSyncedList } from "./syncedList";
import { ensureGroupLeaders } from "./groupLeadersService";
import { cashBankDetails, isCashBank, newWorkerDefaults } from "../utils/banks";
import { accountSharersOf, ownAccountChanged, sharerPayment } from "../utils/leaderAccounts";
import { deleteBlockers } from "../utils/workerMerge";
import { normalizeRut, validateRut } from "../utils/rutUtils";
import { newTempRut } from "../utils/workerRut";
import { toProperName } from "../utils/nameUtils";

// Si empieza con un dígito se busca por RUT; si no, por nombre.
export function detectQueryKind(q) {
  const s = String(q || "").trim();
  if (!s) return null;
  return /^\d/.test(s) ? "rut" : "name";
}

// ── La lista completa de trabajadores ────────────────────────────────────────
// Toda pantalla que la necesita la pide con `listWorkers()`. Es una lista
// sincronizada (`createSyncedList`, services/syncedList.js): la copia del
// navegador se pone al día con lo que cambió, y cada puesta al día cuenta los
// trabajadores (4 lecturas por ~3.300) para que entre lo que se creó o se
// eliminó en otro equipo. Se lee entera en un navegador nuevo, si el conteo no
// calza y cada 30 días, por lo que se edite sin `updatedAt` (a mano en la
// consola de Firebase; el escáner, si vuelve a usarse, tiene que mandarlo).
const workersList = createSyncedList(workersService, {
  order: ["name", "asc"],
  syncKey: "workers.sync",
  fullEveryDays: 30,
  checkCount: true,
});

// La lista y cuántas lecturas costó (0 si salió de la copia). `fresh` pone
// al día sin esperar el minuto.
export const syncWorkers = (opts) => workersList.sync(opts);

export const listWorkers = (opts) => workersList.list(opts);

// El doc id es el rut con el que se creó el trabajador: se trata como
// `workerId` estable y no cambia aunque cambie el rut (Firestore no renombra
// documentos; ver docs/data-model.md). El campo `rut` es el valor legal
// ACTUAL, editable: nace igual al id y puede divergir, p. ej. si el trabajador
// pasa de un rut provisorio (cédula extranjera -B/-H) a uno definitivo. Todo
// lo que necesite identidad estable (agrupar workdays, nóminas, auditoría) usa
// el id/workerId, no `rut`.
//
// Un trabajador puede no tener el campo `rut`; AdminConsole.jsx →
// BackfillWorkerRutFieldSection lo completa.

export async function findWorkerByRut(rut) {
  const normalized = normalizeRut(rut);
  if (!normalized) return null;
  // Primero por docId, el caso más común, que cuesta una sola lectura. La
  // consulta por el campo `rut` corre solo si esa falla: el trabajador cambió
  // de rut y el actual ya no coincide con el id. Quien llama recibe el doc
  // completo; para escribir contra ese trabajador usa `.id`, no el rut buscado.
  // Una ficha unida a otra (`mergedInto`, ver Unir fichas) devuelve la otra.
  const byId = await workersService.getById(normalized);
  const [found] = byId ? [byId] : await workersService.list({ wheres: [["rut", "==", normalized]], take: 1 });
  if (!found?.mergedInto) return found || null; // { id, rut, name, groupLeader?, idQr?, bankDetails? } o null
  return (await workersService.getById(found.mergedInto)) || found;
}

export async function createWorker({ rut, name }) {
  const normalized = normalizeRut(rut);
  if (!validateRut(normalized)) throw new Error("RUT inválido");
  const existing = await findWorkerByRut(normalized);
  if (existing) return existing;
  return workersService.create(
    { rut: normalized, name: toProperName(name) },
    { id: normalized },
  );
}

// Crea la ficha de un trabajador del que solo se sabe el RUT y el nombre, con
// el líder que se le pasa (o el que le toca por su RUT) y la forma de pago de
// `newWorkerDefaults`: la Cuenta RUT del chileno o el efectivo del extranjero.
// El líder entra a la lista de líderes si no está, y uno deshabilitado no se
// usa. Si ya hay una ficha con ese RUT, devuelve esa sin tocarla, con
// `existed`.
export async function createWorkerWithDefaults({ rut, name, groupLeader }) {
  const existing = await findWorkerByRut(rut);
  if (existing) return { worker: existing, existed: true };
  const defaults = newWorkerDefaults(rut);
  const leader = String(groupLeader || defaults.groupLeader || "").trim().toUpperCase();
  const { disabled } = await ensureGroupLeaders([leader]);
  if (disabled.length) throw new Error(`El grupo ${leader} está deshabilitado en la lista de líderes`);
  const created = await createWorker({ rut, name });
  const bankDetails = defaults.bankDetails || (defaults.cash ? cashBankDetails({ rut: created.rut || created.id }) : null);
  const fields = {
    idQr: [],
    ...(leader ? { groupLeader: [leader] } : {}),
    ...(bankDetails ? { bankDetails } : {}),
  };
  await workersService.update(created.id, fields);
  return { worker: { ...created, ...fields }, existed: false };
}

// Crea la ficha de un trabajador temporal: alguien que está trabajando y cuyo
// RUT todavía no llega. Su id es un `TEMP-*` y su `rut` arranca igual, como el
// de cualquier ficha, y queda marcada `isTemp` mientras lo espera. Cuando el
// RUT llega, la ficha se une a la del trabajador real ("Asignar RUT" en la
// grilla del ciclo). Con `id`, la ficha del temporal que ya figura con ese id
// en las labores de un ciclo; si ya existe, devuelve esa.
export async function createTempWorker({ name, groupLeader, id: given }) {
  const id = given || newTempRut();
  const existing = await workersService.getById(id);
  if (existing) return existing;
  const leader = String(groupLeader || "").trim().toUpperCase();
  return workersService.create(
    { rut: id, name: toProperName(name), isTemp: true, ...(leader ? { groupLeader: [leader] } : {}) },
    { id },
  );
}

// Todos los ruts con los que un trabajador puede figurar en documentos: el
// doc id (su rut de creación, inmutable), el `rut` vigente y los intermedios
// de `rutHistory`. Un workday guarda en `workerRut` el rut que tenía el roster
// de la labor cuando se escribió, así que puede ser cualquiera de ellos.
//
// Sirve para resolver con UNA consulta `in`. También acepta un string con una
// sola clave.
export function workerKeys(worker) {
  if (!worker) return [];
  const w = typeof worker === "string" ? { id: worker } : worker;
  const claves = [w.id, w.rut, ...(w.rutHistory || [])].filter(Boolean).map(String);
  return [...new Set(claves)].slice(0, 10); // tope de claves para la consulta `in`
}

// No deja borrar a quien dejaría algo apuntando a una ficha que ya no está
// (`deleteBlockers`): jornadas o anticipos con su rut actual o uno anterior,
// QR, contratos, o un lugar en las labores de un ciclo abierto. Los
// contratos y los ciclos salen de sus listas sincronizadas.
export async function deleteWorkerSafe(worker) {
  const claves = workerKeys(worker);
  if (claves.length === 0) throw new Error("Trabajador inválido");
  const w = typeof worker === "string" ? { id: worker } : worker;
  const [conDias, advances, employments, cycles] = await Promise.all([
    workdaysService.list({ wheres: [["workerRut", "in", claves]], take: 1 }),
    advancesService.list({ wheres: [["workerRut", "in", claves]] }),
    listEmployments(),
    listCycles(),
  ]);
  const blockers = deleteBlockers({ worker: w, hasWorkdays: conDias.length > 0, advances, employments, cycles });
  if (blockers.length) throw new Error(`No se puede eliminar. ${blockers.join(" ")}`);
  return workersService.remove(w.id);
}

// Le pone el grupo a varias fichas de una vez (la revisión de la nómina): cada
// una lo suma primero a su historial (`groupLeader`, `[0]` = el actual), como
// al editarlo en la ficha, en lotes y con un solo registro de auditoría.
// `assignments` es `[{ worker, leader }]`; la que ya tiene ese grupo no se
// escribe. Devuelve cuántas fichas cambió.
export async function assignGroupLeaders(assignments) {
  const uid = auth.currentUser?.uid || null;
  const changes = assignments
    .filter(({ worker, leader }) => worker?.id && leader && (worker.groupLeader || [])[0] !== leader)
    .map(({ worker, leader }) => ({ id: worker.id, before: (worker.groupLeader || [])[0] || "", groupLeader: [leader, ...(worker.groupLeader || [])] }));
  if (!changes.length) return 0;
  await commitInChunks(
    changes.map((c) => (batch) => batch.update(doc(db, "worker", c.id), { groupLeader: c.groupLeader, updatedAt: serverTimestamp(), updatedBy: uid })),
  );
  await logAction({
    action: "groupLeaderAssign",
    entity: "worker",
    meta: { count: changes.length, workers: changes.map((c) => ({ id: c.id, leader: c.groupLeader[0], before: c.before })) },
  });
  // La lista de trabajadores trae las fichas cambiadas. Si no se puede, las
  // trae la próxima puesta al día: la escritura ya está hecha.
  try {
    await syncWorkers({ fresh: true });
  } catch {
    /* la lista se pone al día la próxima vez que se pida */
  }
  return changes.length;
}

// Le pone los datos de pago a varias fichas de una vez (la revisión de la
// nómina): `bankDetails` es la tupla `[RUT de pago, número, tipo, banco]`.
// `assignments` es `[{ worker, bankDetails }]`; la que ya los tiene no se
// escribe. En efectivo no hay cuenta de otra persona, así que la ficha queda
// además sin titular. Devuelve cuántas fichas cambió.
export async function assignPaymentAccounts(assignments) {
  const uid = auth.currentUser?.uid || null;
  const changes = assignments
    .filter(({ worker, bankDetails }) => worker?.id && Array.isArray(bankDetails))
    .map(({ worker, bankDetails }) => ({
      id: worker.id,
      beforeBank: worker.bankDetails?.[3] || "",
      bankDetails,
      clearPayee: isCashBank(bankDetails[3]) && !!worker.paymentName,
      same: JSON.stringify(worker.bankDetails || []) === JSON.stringify(bankDetails),
    }))
    .filter((c) => !c.same || c.clearPayee);
  if (!changes.length) return 0;
  await commitInChunks(
    changes.map((c) => (batch) =>
      batch.update(doc(db, "worker", c.id), {
        bankDetails: c.bankDetails,
        ...(c.clearPayee ? { paymentName: "" } : {}),
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      }),
    ),
  );
  await logAction({
    action: "paymentAccountAssign",
    entity: "worker",
    meta: { count: changes.length, workers: changes.map((c) => ({ id: c.id, bankCode: c.bankDetails[3], beforeBank: c.beforeBank })) },
  });
  // La lista de trabajadores trae las fichas cambiadas. Si no se puede, las
  // trae la próxima puesta al día: la escritura ya está hecha.
  try {
    await syncWorkers({ fresh: true });
  } catch {
    /* la lista se pone al día la próxima vez que se pida */
  }
  return changes.length;
}

// Las otras fichas que cobran en la cuenta propia de `worker` cuando esa
// cuenta cambia a `bankDetails`, con la lista de trabajadores puesta al día.
// Si la cuenta anterior no era suya o no cambia, ninguna (sin leer).
export async function accountSharersOnChange(worker, bankDetails) {
  if (!ownAccountChanged(worker, worker?.bankDetails, bankDetails)) return [];
  return accountSharersOf(await listWorkers({ fresh: true }), worker, worker.bankDetails);
}

// Les pone a las fichas de `sharers`, que cobraban en la cuenta de `owner`, la
// cuenta nueva de `owner` (`bankDetails`, con su titular `paymentName` si es
// de otra persona), en lotes y con un solo registro de auditoría. Devuelve
// cuántas fichas cambió.
export async function moveSharedAccount({ owner, sharers, bankDetails, paymentName }) {
  if (!sharers?.length) return 0;
  const uid = auth.currentUser?.uid || null;
  const changes = sharers.map((w) => ({ id: w.id, before: w.bankDetails || [], ...sharerPayment(w, { owner, bankDetails, paymentName }) }));
  await commitInChunks(
    changes.map((c) => (batch) =>
      batch.update(doc(db, "worker", c.id), { bankDetails: c.bankDetails, paymentName: c.paymentName, updatedAt: serverTimestamp(), updatedBy: uid }),
    ),
  );
  await logAction({
    action: "sharedAccountMove",
    entity: "worker",
    entityId: owner.id,
    meta: { count: changes.length, bankCode: bankDetails[3], workers: changes.map((c) => ({ id: c.id, before: c.before })) },
  });
  // La lista de trabajadores trae las fichas cambiadas. Si no se puede, las
  // trae la próxima puesta al día: la escritura ya está hecha.
  try {
    await syncWorkers({ fresh: true });
  } catch {
    /* la lista se pone al día la próxima vez que se pida */
  }
  return changes.length;
}

export { workersService };
