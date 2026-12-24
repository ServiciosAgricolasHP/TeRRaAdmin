import { doc, serverTimestamp } from "firebase/firestore";
import { updateDoc, writeBatch } from "./readMeter";
import { db, auth } from "../firebase";
import { createAdditiveService, createService } from "./firestoreBase";
import { signerName } from "./signer";
import { workdaysService } from "./index";
import { listCycleWorkdays } from "./workdayCycles";
import { isCashBank } from "../utils/banks";
import { bankFormatOf } from "../utils/bankFormats";
import {
  clearAdvancePayouts,
  restoreAdvancesFromPayroll,
  applyAdvancesToPayroll,
  setPayrollAdvanceAmounts,
} from "./advancesService";
import { mergeCycleDetails, inChosenCycles, stillFreeWorkdays, withPaidPeriods } from "../utils/payrollItem";
import { normalizeRut } from "../utils/rutUtils";
import { pruneSnapshot, syncSnapshotAmounts } from "./payrollSnapshots";
import { payoutTotalOf } from "../utils/advancePayouts";
import { withoutReadmitted, withRemovedKeys } from "../utils/payrollRemoval";
import { applyReviewChange } from "../utils/payrollChecks/payrollChecks";

export const PAYROLL_STATUSES = [
  { value: "pending", label: "Pendiente" },
  { value: "paid", label: "Pagada" },
];

// Ver `listPayrolls` en payrollsList.js. Cada escritura firma con el nombre de
// quien la hace (`updatedByName`, `signerName`), que el detalle muestra junto
// a `updatedAt`.
const payrollsBase = createAdditiveService("payroll", "payrolls");
const signed = (data) => ({ ...data, updatedByName: signerName() });
export const payrollsService = {
  ...payrollsBase,
  create: (data, opts) => payrollsBase.create(signed(data), opts),
  update: (id, data, opts) => payrollsBase.update(id, signed(data), opts),
  upsert: (id, data, opts) => payrollsBase.upsert(id, signed(data), opts),
};

// Dónde van los adjuntos de una nómina (`services/attachments.js`): el
// comprobante de las transferencias, la cartola del banco.
export const payrollAttachments = {
  folder: "payrolls",
  save: (id, attachments) => payrollsService.update(id, { attachments }),
};

// Configuración compartida de la nómina, en un único doc `payrollConfig/main`.
export const payrollConfigService = createService("payrollConfig", "payrollConfig");

// Sin el doc, o con un formato que ya no existe, vale el formato por defecto.
export async function getPayrollConfig() {
  const saved = await payrollConfigService.getById("main");
  return { bankFormat: bankFormatOf(saved?.bankFormat).id };
}

export function savePayrollConfig({ bankFormat }) {
  return payrollConfigService.upsert("main", { bankFormat });
}

// Las jornadas con que se arma una nómina nueva: lo pendiente de los ciclos y
// labores elegidos (`chosen`, ver `newPayrollCycleDetails`) y los días
// puntuales de las personas sueltas (`people`: [{ keys, workdayIds }], con
// `keys` = `workerKeys` de la persona).
//
// Los ciclos salen de las copias por ciclo (`syncWorkdayCycles`), las mismas
// con que la pantalla muestra lo pendiente, puestas al día al tiro: lo
// cambiado y el conteo de los ciclos. Los días de las personas se releen sin
// copia, porque se eligieron en un modal que pudo quedar abierto un buen rato
// y otra nómina pudo tomar alguno. Lo que esa relectura muestra tomado queda
// afuera, aunque la copia de los ciclos lo diera libre. `taken` cuenta los
// días elegidos que quedaron afuera, para avisarlo.
//
// Lo etiquetado con otra nómina no entra, ni los trabajadores temporales
// (TEMP-*), que no entran a una nómina hasta que se les asigna RUT.
export async function workdaysForNewPayroll({ chosen = new Map(), people = [] }) {
  const conLabores = [...chosen].filter(([, laborIds]) => !Array.isArray(laborIds) || laborIds.length > 0);
  const workdays = [];
  const vistas = new Set();
  for (const wd of await listCycleWorkdays(conLabores.map(([cycleId]) => cycleId), { fresh: true })) {
    if (wd.payrollId) continue;
    if (String(wd.workerRut || "").startsWith("TEMP-")) continue;
    if (!inChosenCycles(wd, chosen)) continue;
    workdays.push(wd);
    vistas.add(wd.id);
  }

  const frescas = await Promise.all(
    people.map((p) => (p.keys?.length ? workdaysService.list({ wheres: [["workerRut", "in", p.keys]] }) : [])),
  );
  const ocupadas = new Set();
  let taken = 0;
  people.forEach((p, i) => {
    const { libres, tomadas } = stillFreeWorkdays(frescas[i], p.workdayIds);
    taken += tomadas;
    for (const wd of frescas[i]) if (wd.payrollId) ocupadas.add(wd.id);
    for (const wd of libres) {
      if (vistas.has(wd.id)) continue;
      vistas.add(wd.id);
      workdays.push(wd);
    }
  });
  return { workdays: workdays.filter((wd) => !ocupadas.has(wd.id)), taken };
}

// Etiqueta cada workday incluido con `payrollId`, en batches de hasta 500 (el
// límite de Firestore). `onProgress(done, total)` se llama después de cada tanda.
export async function tagWorkdaysWithPayroll(workdayIds, payrollId, onProgress) {
  await batchUpdateWorkdays(workdayIds, {
    payrollId,
    payrollTaggedAt: serverTimestamp(),
    payrollTaggedBy: auth.currentUser?.uid || null,
  }, onProgress);
}

// Suelta los workdays de la nómina: borra `payrollId` y `paidAt`.
export async function untagWorkdaysFromPayroll(workdayIds, onProgress) {
  await batchUpdateWorkdays(workdayIds, { payrollId: null, paidAt: null }, onProgress);
}

// Sella `paidAt` y `paidBy` en los workdays.
export async function markWorkdaysPaid(workdayIds, onProgress) {
  await batchUpdateWorkdays(workdayIds, {
    paidAt: serverTimestamp(),
    paidBy: auth.currentUser?.uid || null,
  }, onProgress);
}

export async function unmarkWorkdaysPaid(workdayIds, onProgress) {
  await batchUpdateWorkdays(workdayIds, { paidAt: null, paidBy: null }, onProgress);
}

// Aplica un patch a una lista de workdays, con `updatedAt` y `updatedBy`
// (las copias de jornadas del navegador se ponen al día con `updatedAt`), en
// dos niveles:
//
// - `writeBatch` de hasta 500 updates, con los commits en paralelo.
// - `batch.update` es atómico: si UN workday del batch ya no existe (p. ej. se
//   borró con su ciclo y la nómina lo sigue nombrando en `workdayIds`), el
//   batch entero falla con "No document to update". Solo ese batch se
//   reintenta con `updateDoc` uno por uno (de a 50), saltando los `not-found`.
const BATCH_LIMIT = 500;

async function updateWorkdaysIndividually(ids, patch) {
  const concurrency = 50;
  let skipped = 0;
  for (let i = 0; i < ids.length; i += concurrency) {
    const chunk = ids.slice(i, i + concurrency);
    await Promise.all(
      chunk.map(async (id) => {
        try {
          await updateDoc(doc(db, "workdays", id), patch);
        } catch (err) {
          const msg = String(err?.message || "");
          if (err?.code === "not-found" || /No document to update/.test(msg)) {
            skipped += 1;
            return;
          }
          throw err;
        }
      }),
    );
  }
  return skipped;
}

async function batchUpdateWorkdays(ids, fields, onProgress) {
  if (!ids || ids.length === 0) return;
  const patch = { ...fields, updatedAt: serverTimestamp(), updatedBy: auth.currentUser?.uid || null };
  const total = ids.length;
  let done = 0;
  let skipped = 0;
  if (onProgress) onProgress(0, total);

  const chunks = [];
  for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
    chunks.push(ids.slice(i, i + BATCH_LIMIT));
  }

  await Promise.all(
    chunks.map(async (chunk) => {
      try {
        const batch = writeBatch(db);
        for (const id of chunk) batch.update(doc(db, "workdays", id), patch);
        await batch.commit();
      } catch (err) {
        const msg = String(err?.message || "");
        const notFound = err?.code === "not-found" || /No document to update/.test(msg);
        if (!notFound) throw err;
        // Batch con referencias muertas — reintento individual solo acá.
        skipped += await updateWorkdaysIndividually(chunk, patch);
      }
      done += chunk.length;
      if (onProgress) onProgress(done, total);
    }),
  );

  if (skipped > 0) {
    console.warn(
      `batchUpdateWorkdays: ${skipped}/${ids.length} workdays ya no existen (probablemente borrados con su ciclo). Continuando con los demás.`,
    );
  }
  workdaysService.invalidate();
}

export async function markPaid(id, workdayIds = [], onProgress) {
  // Si las transferencias ya se sellaron aparte (ver "pago en dos tiempos"),
  // solo falta sellar los workdays de efectivo: re-estampar los de banco les
  // pisaría la fecha real en que salió la transferencia.
  const p = await payrollsService.getById(id);
  const ids = p?.bankPaidAt ? cashWorkdayIdsOf(p) : workdayIds;
  await markWorkdaysPaid(ids, onProgress);
  // `bankPaidAt` NO se limpia: queda como registro de cuándo salió el banco.
  // `pendingCashOf` ya devuelve 0 para las nóminas pagadas, así que no estorba.
  return payrollsService.update(id, { status: "paid", paidAt: new Date().toISOString() });
}

// ───────────────── Pago en dos tiempos (banco / efectivo) ─────────────────
// Salen las transferencias y el efectivo queda debiéndose para la vuelta
// siguiente: `bankPaidAt` es el flag que lo marca. La nómina sigue en
// `pending` (no está pagada entera), así que ninguna comparación
// `status === "paid"` de la app cambia de significado.
//
// La deuda de efectivo NO se guarda como campo: se deriva siempre con
// `pendingCashOf`, para que no exista un booleano que pueda quedar
// desincronizado de los items.

export const bankWorkdayIdsOf = (p) =>
  (p?.items || []).filter((it) => !isCashBank(it.bankCode)).flatMap((it) => it.workdayIds || []);

export const cashWorkdayIdsOf = (p) =>
  (p?.items || []).filter((it) => isCashBank(it.bankCode)).flatMap((it) => it.workdayIds || []);

// Items de efectivo que esta nómina todavía debe entregar.
export function pendingCashItemsOf(payroll) {
  if (!payroll?.bankPaidAt || payroll.status === "paid") return [];
  const alreadyPaid = new Set(payroll.cashPaidRuts || []);
  return (payroll.items || []).filter((it) => isCashBank(it.bankCode) && !alreadyPaid.has(it.rut));
}

// Plata de efectivo que esta nómina todavía debe entregar. Es 0 si ya está
// pagada entera, y también si las transferencias no se pagaron: ahí no hay
// deuda vencida, simplemente la nómina no se pagó todavía. Esa distinción es
// justamente para lo que sirve el flag.
export function pendingCashOf(payroll) {
  return pendingCashItemsOf(payroll).reduce((s, it) => s + (Number(it.amount) || 0), 0);
}

export async function markBankPaid(payrollId, onProgress) {
  const p = await payrollsService.getById(payrollId);
  if (!p) throw new Error("Nómina no encontrada");
  if (p.status === "paid") throw new Error("La nómina ya está pagada entera.");
  await markWorkdaysPaid(bankWorkdayIdsOf(p), onProgress);
  return payrollsService.update(payrollId, {
    bankPaidAt: new Date().toISOString(),
    bankPaidBy: auth.currentUser?.uid || null,
  });
}

export async function revertBankPaid(payrollId, onProgress) {
  const p = await payrollsService.getById(payrollId);
  if (!p) throw new Error("Nómina no encontrada");
  if (p.status === "paid") {
    throw new Error("La nómina está pagada entera — revierte el pago completo.");
  }
  await unmarkWorkdaysPaid(bankWorkdayIdsOf(p), onProgress);
  return payrollsService.update(payrollId, { bankPaidAt: null, bankPaidBy: null });
}

// Personas de efectivo que cobraron sueltas, antes que el resto de su grupo.
// Solo se registra el rut: NO se estampa `paidAt` en sus workdays, porque ese
// campo significa "la nómina se marcó pagada". `markPaid` los sella a todos al
// final.
export async function setCashPaidRuts(payrollId, ruts) {
  return payrollsService.update(payrollId, { cashPaidRuts: [...new Set(ruts || [])] });
}

// Marca o desmarca alertas de la revisión de la nómina (`reviewedChecks`, ver
// "Revisión de la nómina" en docs/screens/payroll.md). `change` es lo que hizo
// quien marcó (`applyReviewChange`), y se aplica sobre lo guardado en ese
// momento: lo que marcó otra persona mientras tanto se conserva. Devuelve las
// revisadas como quedaron. Solo con la nómina pendiente: una pagada queda como
// se pagó.
export async function saveReviewChange(payrollId, change) {
  const p = await payrollsService.getById(payrollId);
  if (!p) throw new Error("La nómina ya no existe.");
  if (p.status === "paid") throw new Error("La nómina está pagada — revierte el pago antes de marcar alertas.");
  const reviewedChecks = applyReviewChange(p.reviewedChecks || [], change);
  await payrollsService.update(payrollId, { reviewedChecks });
  return reviewedChecks;
}

// El grupo de varias personas de una nómina pendiente (`leaderByRut`: RUT del
// item → grupo), en la nómina y en su JSON. Se puede con las transferencias
// pagadas: el grupo no mueve plata, solo arma los sobres del efectivo.
export async function setItemsGroupLeader(payrollId, leaderByRut) {
  const p = await payrollsService.getById(payrollId);
  if (!p) throw new Error("La nómina ya no existe.");
  if (p.status === "paid") throw new Error("La nómina está pagada — revierte el pago antes de cambiar grupos.");
  const items = (p.items || []).map((it) => (leaderByRut[it.rut] ? { ...it, groupLeader: leaderByRut[it.rut] } : it));
  await payrollsService.update(payrollId, { items });
  await syncSnapshotAmounts(payrollId, { items });
}

// Los datos de pago de varias personas de una nómina pendiente
// (`assignments`: `[{ rut, person, bankDetails }]`), en la nómina y en su
// JSON. Cada `bankDetails` es `[RUT de pago, número, tipo, banco]`, y el pago
// queda a nombre de la propia persona. Cambiar de cuenta se puede con las
// transferencias pagadas: no mueve plata ya pagada, solo el archivo por pagar.
// Pasar a efectivo sí la mueve, así que recalcula la cabecera y, con las
// transferencias pagadas, no se puede.
export async function setItemsPayment(payrollId, assignments) {
  const p = await payrollsService.getById(payrollId);
  if (!p) throw new Error("La nómina ya no existe.");
  if (p.status === "paid") throw new Error("La nómina está pagada — revierte el pago antes de cambiar cuentas.");
  const keys = assignments.map((a) => ({
    ids: new Set([a.rut, a.person].filter(Boolean).map(normalizeRut)),
    bankDetails: a.bankDetails,
  }));
  const moved = [];
  const items = (p.items || []).map((it) => {
    const match = keys.find((k) => k.ids.has(normalizeRut(it.rut)) || (it.workerId && k.ids.has(normalizeRut(it.workerId))));
    if (!match) return it;
    const [paymentRut, accountNumber, accountType, bankCode] = match.bankDetails;
    if (isCashBank(bankCode) !== isCashBank(it.bankCode)) moved.push(it.rut);
    return { ...it, paymentRut, paymentName: "", accountNumber, accountType, bankCode };
  });
  // Cambiar de banco a efectivo (o al revés) mueve plata de un total al otro,
  // así que la cabecera se recalcula. Con las transferencias ya pagadas no se
  // puede: esa plata ya salió a las cuentas.
  if (moved.length && p.bankPaidAt) {
    throw new Error("Las transferencias de esta nómina ya se pagaron — reviértelas antes de cambiar a efectivo.");
  }
  const aggregates = moved.length ? recalcPayrollAggregates(items) : null;
  await payrollsService.update(payrollId, aggregates || { items });
  await syncSnapshotAmounts(payrollId, { items, ...(aggregates ? { aggregates } : {}) });
}

// Una nómina con las transferencias ya pagadas no se puede editar: sacar un
// trabajador de banco liberaría sus días y le restauraría los anticipos a
// alguien que ya tiene la plata en la cuenta.
export function assertEditable(p, verb = "editar") {
  if (p.status === "paid") {
    throw new Error(`La nómina está pagada — revierte el pago antes de ${verb}.`);
  }
  if (p.bankPaidAt) {
    throw new Error(`Las transferencias de esta nómina ya se pagaron — reviértelas antes de ${verb}.`);
  }
}

// ───────────────────────── Edición parcial ─────────────────────────
// "Achicar" una nómina pendiente sin eliminarla entera: sacar un trabajador.
// Sacar ciclos o labores es recalcular sin ellos (`services/payrollRecalc.js`).
// La nómina tiene que estar `pending`; si está pagada, primero se revierte el
// pago.
//
// Efectos:
//   - Suelta los workdays del trabajador (libera `payrollId`) y todos sus
//     anticipos.
//   - Recalcula `items`, `total`, `bankTotal`, `cashTotal`, `workerCount`,
//     `bankCount`, `cashCount`, `advanceIds`, `advanceTotal`.

export function recalcPayrollAggregates(items) {
  const bank = items.filter((it) => !isCashBank(it.bankCode));
  const cash = items.filter((it) => isCashBank(it.bankCode));
  return {
    items,
    total: items.reduce((s, x) => s + (Number(x.amount) || 0), 0),
    bankTotal: bank.reduce((s, x) => s + (Number(x.amount) || 0), 0),
    cashTotal: cash.reduce((s, x) => s + (Number(x.amount) || 0), 0),
    advanceTotal: items.reduce((s, x) => s + (Number(x.advance) || 0), 0),
    payoutTotal: payoutTotalOf(items),
    workerCount: items.length,
    bankCount: bank.length,
    cashCount: cash.length,
    advanceIds: items.flatMap((x) => x.advanceIds || []),
  };
}

// Saca personas de una nómina pendiente en una sola pasada: suelta sus
// jornadas, devuelve sus anticipos y bonos, deja sin entregar lo que la nómina
// les entregaba, y escribe la nómina y su JSON una vez. La nómina las recuerda
// en `removedWorkerKeys`: Recalcular y "✎ Editar ciclos" no las vuelven a
// traer. Con `keepCashPaid`, quien ya cobró el efectivo (`cashPaidRuts`, como
// está guardado ahora) se queda. Devuelve los items de quienes salieron.
// `onProgress(paso, hechas, total)` avisa el paso en curso: "untag" (las
// jornadas, cuántas van), "advances", "payroll" y "snapshot".
export async function removeWorkersFromPayroll(payrollId, ruts, { keepCashPaid = false, onProgress } = {}) {
  const p = await payrollsService.getById(payrollId);
  if (!p) throw new Error("Nómina no encontrada");
  assertEditable(p);
  const items = Array.isArray(p.items) ? p.items : [];
  const wanted = new Set(ruts || []);
  const paid = new Set(keepCashPaid ? p.cashPaidRuts || [] : []);
  const leaving = items.filter((it) => wanted.has(it.rut) && !paid.has(it.rut));
  if (!leaving.length) {
    throw new Error(wanted.size === 1 ? `Trabajador ${[...wanted][0]} no está en esta nómina` : "Esas personas ya no están en esta nómina.");
  }

  const workdayIds = leaving.flatMap((it) => it.workdayIds || []);
  await untagWorkdaysFromPayroll(workdayIds, (done, total) => onProgress?.("untag", done, total));
  const advanceIds = leaving.flatMap((it) => it.advanceIds || []);
  const payoutIds = leaving.flatMap((it) => (it.payoutApplications || []).map((x) => x.advanceId));
  if (advanceIds.length || payoutIds.length) onProgress?.("advances");
  if (advanceIds.length) await restoreAdvancesFromPayroll(advanceIds, payrollId);
  if (payoutIds.length) await clearAdvancePayouts(payoutIds, payrollId);

  const out = new Set(leaving.map((it) => it.rut));
  const newItems = items.filter((it) => !out.has(it.rut));
  const aggregates = recalcPayrollAggregates(newItems);
  onProgress?.("payroll");
  await payrollsService.update(payrollId, { ...aggregates, removedWorkerKeys: withRemovedKeys(p.removedWorkerKeys, leaving) });
  onProgress?.("snapshot");
  await pruneSnapshot(payrollId, { items: newItems, aggregates, releasedWorkdayIds: workdayIds });
  return leaving;
}

// Saca a una persona (`removeWorkersFromPayroll`).
export function removeWorkerFromPayroll(payrollId, workerRut, onProgress) {
  return removeWorkersFromPayroll(payrollId, [workerRut], { onProgress });
}

// Agrega ciclos a una nómina pendiente ya creada (sacarlos es recalcular sin
// ellos, ver `services/payrollRecalc.js`). El llamador (Payroll.jsx) trae `items` ya
// recalculado (trabajadores existentes con su byCycle/grossAmount ampliado y
// trabajadores nuevos con su anticipo/bono aplicado), porque esa cuenta
// depende de datos cargados en pantalla (ciclos, trabajadores, catálogo). Acá
// solo se persiste: recalcula los totales agregados y suma los ciclos a la
// metadata.
//
// Un ciclo que ya estaba en la nómina no se repite: se le suman las labores
// (`mergeCycleDetails`). Pasa al agregar las labores que faltaban de un ciclo,
// o días puntuales de una persona en un ciclo que ya estaba. Con `workdays`
// (las jornadas que se agregan), el período de esos ciclos crece hasta
// cubrirlas. Quien queda en `items` deja de estar entre los sacados
// (`removedWorkerKeys`).
export async function addCyclesToPayroll(payrollId, { items, cycleDetailsToAdd = [], workdays = [] }) {
  const p = await payrollsService.getById(payrollId);
  if (!p) throw new Error("Nómina no encontrada");
  assertEditable(p);
  const aggregates = recalcPayrollAggregates(items);
  const yaEstan = new Set(p.cycleIds || []);
  const nuevos = cycleDetailsToAdd.filter((c) => !yaEstan.has(c.id));
  const cycleIds = [...(p.cycleIds || []), ...nuevos.map((c) => c.id)];
  const cycleLabels = [...(p.cycleLabels || []), ...nuevos.map((c) => c.label)];
  const cycleDetails = withPaidPeriods(mergeCycleDetails(p.cycleDetails || [], cycleDetailsToAdd), workdays, { extend: true });
  const removedWorkerKeys = withoutReadmitted(p.removedWorkerKeys, items);
  await payrollsService.update(payrollId, {
    ...aggregates,
    cycleIds,
    cycleLabels,
    cycleDetails,
    ...(removedWorkerKeys ? { removedWorkerKeys } : {}),
  });
  return aggregates;
}

// Agrega jornadas a una nómina pendiente con los items ya armados por
// `planAddWorkdays`: escribe la nómina, etiqueta las jornadas, sube los
// anticipos que crecen (`advanceTargets`) y aplica los anticipos y bonos
// nuevos. Mismo orden que "Generar": primero el documento, para que una falla
// a mitad de camino no deje jornadas etiquetadas a una nómina que no las
// cuenta. El guard de `assertEditable` corre antes de tocar nada.
// `onProgress(paso, hechas, total)` avisa el paso en curso: "payroll", "tag"
// (las jornadas, cuántas van) y "advances".
export async function addWorkdaysToPayroll(
  payrollId,
  { items, cycleDetailsToAdd = [], workdayIds = [], workdays = [], advanceApplications = [], advanceTargets = [] },
  onProgress,
) {
  onProgress?.("payroll");
  const aggregates = await addCyclesToPayroll(payrollId, { items, cycleDetailsToAdd, workdays });
  await tagWorkdaysWithPayroll(workdayIds, payrollId, (done, total) => onProgress?.("tag", done, total));
  if (advanceTargets.length || advanceApplications.length) onProgress?.("advances");
  if (advanceTargets.length) await setPayrollAdvanceAmounts(payrollId, advanceTargets);
  if (advanceApplications.length) await applyAdvancesToPayroll(advanceApplications, payrollId);
  return aggregates;
}

export async function markPending(id, workdayIds = [], onProgress) {
  await unmarkWorkdaysPaid(workdayIds, onProgress);
  // Revierte el pago entero, así que también borra el sello de las
  // transferencias y las personas que habían cobrado sueltas.
  return payrollsService.update(id, {
    status: "pending",
    paidAt: null,
    bankPaidAt: null,
    bankPaidBy: null,
    cashPaidRuts: [],
  });
}
