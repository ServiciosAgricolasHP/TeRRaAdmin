// El árbol de faenas y ciclos que ve la app de asistencia
// (`attendanceCycles/{cycleId}`), al día con `cycles`, `faenas` y `subfaenas`.
//
// Lo lee una cuenta de terreno para elegir dónde pasa lista. Las reglas no
// filtran campos, así que `cycles` queda fuera de su alcance: un ciclo trae la
// matriz de precios por día, las tarifas de cada labor y el margen
// (`summaryTotals`). Acá va solo lo que no es plata, con los nombres de la
// faena y la subfaena ya resueltos, así la app lee una sola colección.
//
// Se calcula desde los documentos vivos, no desde el evento: una entrega
// repetida o fuera de orden deja el valor correcto.

import { FieldValue } from "firebase-admin/firestore";

export const ATTENDANCE_CYCLES = "attendanceCycles";
const CYCLES = "cycles";
const FAENAS = "faenas";
const SUBFAENAS = "subfaenas";
const BATCH_SIZE = 450;

const text = (value) => (value == null ? "" : String(value));

// Las labores del ciclo, con lo que la asistencia necesita para nombrarlas.
// `baseDayDefault`, `bonusManejo`, `bonusSupervision` y `overtimeRate` son
// montos y no salen de la oficina.
const laborsOf = (cycle) =>
  (Array.isArray(cycle?.labors) ? cycle.labors : []).map((labor) => ({
    id: text(labor?.id),
    name: text(labor?.name),
    type: text(labor?.type),
  }));

// La nómina del ciclo: las personas de todas sus labores, una sola vez cada
// una. `monthly` dice cómo se le paga a esa persona y no se copia.
function workersOf(cycle) {
  const seen = new Map();
  for (const labor of Array.isArray(cycle?.labors) ? cycle.labors : []) {
    for (const worker of Array.isArray(labor?.workers) ? labor.workers : []) {
      const rut = text(worker?.rut);
      if (!rut || seen.has(rut)) continue;
      const entry = { rut, name: text(worker?.name) };
      if (worker?.isTemp) entry.isTemp = true;
      const leader = text(worker?.groupLeader);
      if (leader) entry.groupLeader = leader;
      seen.set(rut, entry);
    }
  }
  return [...seen.values()].sort((a, b) => a.rut.localeCompare(b.rut));
}

// Lo que la proyección saca del ciclo, o null si no existe. Separado de los
// nombres porque es lo único que trae el evento de `cycles`.
export function cyclePartOf(cycle) {
  if (!cycle) return null;
  return {
    faenaId: text(cycle.faenaId),
    subfaenaId: text(cycle.subfaenaId),
    cycleLabel: text(cycle.label),
    status: text(cycle.status) || "open",
    startDate: text(cycle.startDate),
    days: (Array.isArray(cycle.days) ? cycle.days : []).map(text),
    labors: laborsOf(cycle),
    workers: workersOf(cycle),
  };
}

// La proyección entera, o null si el ciclo no existe.
export function attendanceCycleOf(cycle, faena, subfaena) {
  const part = cyclePartOf(cycle);
  if (!part) return null;
  return { ...part, faenaName: text(faena?.name), subfaenaName: text(subfaena?.name) };
}

// Si el cambio entre dos versiones de un ciclo toca la proyección. Cambiar un
// precio, una anotación del día o un adjunto no la toca, que es la mayoría de
// las escrituras de un ciclo.
export function touchesAttendanceCycle(before, after) {
  return JSON.stringify(cyclePartOf(before)) !== JSON.stringify(cyclePartOf(after));
}

async function docData(db, collection, id) {
  if (!id) return null;
  const snap = await db.collection(collection).doc(id).get();
  return snap.exists ? snap.data() : null;
}

// Pone al día la proyección del ciclo `id`. Sin ciclo, la borra.
export async function applyAttendanceCycle(db, id) {
  const cycle = await docData(db, CYCLES, id);
  const ref = db.collection(ATTENDANCE_CYCLES).doc(id);
  if (!cycle) {
    await ref.delete();
    return { projection: "deleted" };
  }
  const [faena, subfaena] = await Promise.all([
    docData(db, FAENAS, text(cycle.faenaId)),
    docData(db, SUBFAENAS, text(cycle.subfaenaId)),
  ]);
  const projection = attendanceCycleOf(cycle, faena, subfaena);
  await ref.set({ ...projection, updatedAt: FieldValue.serverTimestamp() });
  return { projection: "set" };
}

async function commitInChunks(db, ops) {
  for (let i = 0; i < ops.length; i += BATCH_SIZE) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + BATCH_SIZE)) op(batch);
    await batch.commit();
  }
}

// Copia el nombre nuevo de una faena o una subfaena en las proyecciones que lo
// llevan. El nombre está copiado adentro: sin esto, renombrar deja las
// proyecciones con el nombre viejo.
export async function applyParentName(db, collection, id) {
  const field = collection === FAENAS ? "faenaId" : "subfaenaId";
  const nameField = collection === FAENAS ? "faenaName" : "subfaenaName";
  const parent = await docData(db, collection, id);
  const name = text(parent?.name);
  const snap = await db.collection(ATTENDANCE_CYCLES).where(field, "==", id).get();
  const ops = [];
  for (const doc of snap.docs) {
    if (text(doc.data()[nameField]) === name) continue;
    ops.push((b) => b.update(doc.ref, { [nameField]: name, updatedAt: FieldValue.serverTimestamp() }));
  }
  await commitInChunks(db, ops);
  return { matched: snap.size, renamed: ops.length };
}

// Rehace las proyecciones desde `cycles` y cuenta en qué diferían. Escribe solo
// lo que cambió. Repara lo que `syncAttendanceCycle` no alcanzó a escribir.
export async function rebuildAttendanceCycles(db) {
  const [cyclesSnap, projectionsSnap, faenasSnap, subfaenasSnap] = await Promise.all([
    db.collection(CYCLES).get(),
    db.collection(ATTENDANCE_CYCLES).get(),
    db.collection(FAENAS).get(),
    db.collection(SUBFAENAS).get(),
  ]);

  const faenas = new Map(faenasSnap.docs.map((d) => [d.id, d.data()]));
  const subfaenas = new Map(subfaenasSnap.docs.map((d) => [d.id, d.data()]));
  const current = new Map(projectionsSnap.docs.map((d) => [d.id, d.data()]));
  const ops = [];
  const result = { cycles: cyclesSnap.size, set: 0, removed: 0 };

  for (const doc of cyclesSnap.docs) {
    const cycle = doc.data();
    const projection = attendanceCycleOf(cycle, faenas.get(text(cycle.faenaId)), subfaenas.get(text(cycle.subfaenaId)));
    const stored = current.get(doc.id);
    current.delete(doc.id);
    const { updatedAt: _updatedAt, ...storedFields } = stored || {};
    if (stored && JSON.stringify(storedFields) === JSON.stringify(projection)) continue;
    ops.push((b) => b.set(db.collection(ATTENDANCE_CYCLES).doc(doc.id), { ...projection, updatedAt: FieldValue.serverTimestamp() }));
    result.set += 1;
  }

  for (const id of current.keys()) {
    ops.push((b) => b.delete(db.collection(ATTENDANCE_CYCLES).doc(id)));
    result.removed += 1;
  }

  await commitInChunks(db, ops);
  return result;
}
