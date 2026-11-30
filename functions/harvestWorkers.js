// La ficha esencial de cada trabajador (`harvestWorkers/{id}`) y el padrón de
// cada prefijo QR (`qrPrefixes/{PREFIJO}.padron`), al día con `worker/{id}`.
// Los lee el escáner (scan_IS): la ficha esencial, con lo que una supervisora
// ve y edita de una persona (las reglas no filtran campos, así que `worker`
// queda fuera de su alcance); el padrón, para resolver un QR sin señal.
//
// Las dos se calculan desde la ficha viva, no desde el evento: una entrega
// repetida o fuera de orden deja el valor correcto.

import { FieldValue } from "firebase-admin/firestore";

export const HARVEST_WORKERS = "harvestWorkers";
const WORKERS = "worker";
const QR_PREFIXES = "qrPrefixes";
const BATCH_SIZE = 450;

// Un código es `PREFIJO-NÚMERO`, en mayúsculas; el prefijo es la cosecha.
const CODE_RE = /^([A-Z]{1,5})-\d{1,10}$/;
const normalizeCode = (code) => String(code ?? "").trim().toUpperCase();
const prefixOf = (code) => CODE_RE.exec(code)?.[1] || "";

const isActive = (worker) => !!worker && !worker.mergedInto;
const codesOf = (worker) =>
  isActive(worker) && Array.isArray(worker.idQr)
    ? [...new Set(worker.idQr.map(normalizeCode).filter((c) => CODE_RE.test(c)))]
    : [];
const leaderOf = (worker) => (Array.isArray(worker?.groupLeader) ? worker.groupLeader[0] || "" : "");

// Lo que ve el escáner de una ficha, o null si no tiene (borrada o unida a
// otra).
export function harvestWorkerOf(id, worker) {
  if (!isActive(worker)) return null;
  return {
    rut: String(worker.rut || id),
    name: String(worker.name || ""),
    idQr: codesOf(worker),
    groupLeader: Array.isArray(worker.groupLeader) ? worker.groupLeader.map(String) : [],
    bankDetails: Array.isArray(worker.bankDetails) ? worker.bankDetails.map((v) => (v == null ? "" : String(v))) : [],
    paymentName: String(worker.paymentName || ""),
    email: String(worker.email || ""),
  };
}

// La entrada del padrón de una persona. `rut` es el id de la ficha: es lo que
// el escáner escribe en el pesaje, y TeRRa lo resuelve por las dos vías.
const rosterEntryOf = (id, worker) => ({ rut: id, name: String(worker.name || ""), groupLeader: leaderOf(worker) });
const sameEntry = (a, b) => !!a && !!b && a.rut === b.rut && (a.name || "") === b.name && (a.groupLeader || "") === b.groupLeader;

// Si el cambio entre dos versiones de una ficha toca la ficha esencial o el
// padrón. Lo demás (la dirección, la AFP, `updatedAt`) no los cambia.
export function touchesHarvestData(id, before, after) {
  return JSON.stringify(harvestWorkerOf(id, before)) !== JSON.stringify(harvestWorkerOf(id, after));
}

// Pone al día la ficha esencial y las entradas del padrón de la ficha `id`.
// `previous` es la versión anterior del evento: sus códigos, si los soltó, se
// sacan del padrón mientras sigan siendo de ella. Un prefijo sin documento se
// salta: el padrón vive en el documento del prefijo, y crearlo armaría un
// prefijo que nadie configuró.
export async function applyHarvestWorker(db, id, previous = null) {
  const snap = await db.collection(WORKERS).doc(id).get();
  const worker = snap.exists ? snap.data() : null;

  const card = harvestWorkerOf(id, worker);
  const cardRef = db.collection(HARVEST_WORKERS).doc(id);
  if (card) await cardRef.set({ ...card, updatedAt: FieldValue.serverTimestamp() });
  else await cardRef.delete();

  const live = codesOf(worker);
  const byPrefix = new Map();
  for (const code of new Set([...codesOf(previous), ...live])) {
    const pfx = prefixOf(code);
    if (!byPrefix.has(pfx)) byPrefix.set(pfx, []);
    byPrefix.get(pfx).push(code);
  }

  const result = { card: card ? "set" : "deleted", set: 0, removed: 0, missingPrefixes: [] };
  for (const [pfx, codes] of byPrefix) {
    const ref = db.collection(QR_PREFIXES).doc(pfx);
    const outcome = await db.runTransaction(async (tx) => {
      const prefixSnap = await tx.get(ref);
      if (!prefixSnap.exists) return null;
      const roster = prefixSnap.data().padron || {};
      const patch = {};
      let set = 0;
      let removed = 0;
      for (const code of codes) {
        const current = roster[code];
        if (live.includes(code)) {
          const entry = rosterEntryOf(id, worker);
          if (!sameEntry(current, entry)) {
            patch[`padron.${code}`] = entry;
            set += 1;
          }
        } else if (current?.rut === id) {
          patch[`padron.${code}`] = FieldValue.delete();
          removed += 1;
        }
      }
      if (set || removed) tx.update(ref, { ...patch, updatedAt: FieldValue.serverTimestamp() });
      return { set, removed };
    });
    if (!outcome) result.missingPrefixes.push(pfx);
    else {
      result.set += outcome.set;
      result.removed += outcome.removed;
    }
  }
  return result;
}

async function commitInChunks(db, ops) {
  for (let i = 0; i < ops.length; i += BATCH_SIZE) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + BATCH_SIZE)) op(batch);
    await batch.commit();
  }
}

// Rehace desde `worker` todas las fichas esenciales y los padrones de los
// prefijos configurados, y cuenta en qué diferían. Escribe solo lo que cambió.
// Un código de dos personas queda con la de id mayor, siempre la misma.
export async function rebuildHarvestWorkers(db) {
  const [workersSnap, cardsSnap, prefixesSnap] = await Promise.all([
    db.collection(WORKERS).get(),
    db.collection(HARVEST_WORKERS).get(),
    db.collection(QR_PREFIXES).get(),
  ]);

  const cards = new Map(cardsSnap.docs.map((d) => [d.id, d.data()]));
  const ops = [];
  const result = { workers: workersSnap.size, cards: { set: 0, removed: 0 }, roster: { added: 0, removed: 0, changed: 0 }, duplicated: [], missingPrefixes: [] };

  const expected = new Map(prefixesSnap.docs.map((d) => [d.id, {}]));
  const owners = new Map();
  const workers = [...workersSnap.docs].sort((a, b) => a.id.localeCompare(b.id));
  for (const doc of workers) {
    const worker = doc.data();
    const card = harvestWorkerOf(doc.id, worker);
    const current = cards.get(doc.id);
    cards.delete(doc.id);
    if (card) {
      const { updatedAt: _updatedAt, ...currentCard } = current || {};
      if (!current || JSON.stringify(harvestWorkerOf(doc.id, currentCard)) !== JSON.stringify(card)) {
        ops.push((b) => b.set(db.collection(HARVEST_WORKERS).doc(doc.id), { ...card, updatedAt: FieldValue.serverTimestamp() }));
        result.cards.set += 1;
      }
    } else if (current) {
      ops.push((b) => b.delete(db.collection(HARVEST_WORKERS).doc(doc.id)));
      result.cards.removed += 1;
    }

    for (const code of codesOf(worker)) {
      const pfx = prefixOf(code);
      if (!expected.has(pfx)) {
        if (!result.missingPrefixes.includes(pfx)) result.missingPrefixes.push(pfx);
        continue;
      }
      if (owners.has(code) && !result.duplicated.includes(code)) result.duplicated.push(code);
      owners.set(code, doc.id);
      expected.get(pfx)[code] = rosterEntryOf(doc.id, worker);
    }
  }
  for (const id of cards.keys()) {
    ops.push((b) => b.delete(db.collection(HARVEST_WORKERS).doc(id)));
    result.cards.removed += 1;
  }

  for (const doc of prefixesSnap.docs) {
    const current = doc.data().padron || {};
    const next = expected.get(doc.id);
    let differs = false;
    for (const [code, entry] of Object.entries(next)) {
      if (!current[code]) result.roster.added += 1;
      else if (!sameEntry(current[code], entry)) result.roster.changed += 1;
      else continue;
      differs = true;
    }
    for (const code of Object.keys(current)) {
      if (!next[code]) {
        result.roster.removed += 1;
        differs = true;
      }
    }
    // El mapa entero: un merge nunca borraría los códigos que dejaron de estar
    // asignados.
    if (differs) ops.push((b) => b.update(doc.ref, { padron: next, updatedAt: FieldValue.serverTimestamp() }));
  }

  await commitInChunks(db, ops);
  return result;
}
