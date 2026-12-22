// Recalcular una nómina pendiente: compararla contra la producción vigente de
// sus ciclos y dejarla como si se armara hoy. También es la forma de cambiarle
// los ciclos o las labores en un solo paso: lo que se saca (`removed`) no entra
// a la cuenta y lo que se agrega (`added`) entra a su alcance, así la nómina
// queda como si se hubiera armado con esos ciclos.
//
// `planPayrollRecalc` arma la vista previa sin escribir nada y
// `applyPayrollRecalc` la guarda. La regla de cada parte vive en
// src/utils/payrollItem.js (`planRecalcExisting`, `allocateAdvances`,
// `inRecalcScope`, `cycleScopeAfterEdit`).
import { listCycleWorkdays } from "./workdayCycles";
import {
  payrollsService,
  assertEditable,
  recalcPayrollAggregates,
  tagWorkdaysWithPayroll,
  untagWorkdaysFromPayroll,
} from "./payrollsService";
import {
  listPendingForWorkers,
  readPayrollApplications,
  setPayrollAdvanceAmounts,
  applyAdvancesToPayroll,
  advanceRemaining,
  advanceSign,
  advanceDueNow,
} from "./advancesService";
import { syncSnapshotAfterRecalc } from "./payrollSnapshots";
import { snapshotCycleOf, snapshotLaborsOf, snapshotWorkdayOf, snapshotAdvanceOf } from "../utils/snapshotShapes";
import { withFreshCycles } from "./jobLists";
import { aggregateWorkerAmounts, normalizeLeader } from "../utils/payroll";
import { payableAccountNumber } from "../utils/banks";
import {
  allocateAdvances,
  advanceTopUps,
  withAddedAdvances,
  topUpTargets,
  advanceNote,
  payoutOf,
  recalcNeedsRefit,
  planRecalcExisting,
  payrollLaborScope,
  inRecalcScope,
  isRemovedFromPayroll,
  cycleScopeAfterEdit,
  withPaidPeriods,
  withLiveNames,
  cycleDetailChanges,
} from "../utils/payrollItem";
import { currentRutResolver } from "../utils/workerRut";
import { isRemovedWorker } from "../utils/payrollRemoval";
import { holdReasonOf, nextSkippedIds, skippedIdsOf } from "../utils/advanceSchedule";
import { localIsoDate } from "../utils/dates";

// Los datos de cuenta y de grupo de la ficha de un trabajador, con la forma de
// un item de nómina. Con estos entra quien se agrega a una nómina, y contra
// estos compara Recalcular.
export function liveProfileOf(w) {
  const bd = w?.bankDetails || [];
  return {
    name: w?.name || "",
    paymentRut: bd[0] || w?.rut || "",
    paymentName: w?.paymentName || "",
    accountNumber: payableAccountNumber(bd[1], bd[3]),
    bankCode: bd[3] || "",
    accountType: bd[2] != null ? Number(bd[2]) : 3,
    email: w?.email || "",
    groupLeader: normalizeLeader(w?.groupLeader?.[0]) || "",
  };
}

const PROFILE_FIELDS = [
  { key: "name", label: "Nombre" },
  { key: "paymentRut", label: "RUT de pago" },
  { key: "paymentName", label: "Titular de la cuenta" },
  { key: "accountNumber", label: "N° de cuenta" },
  { key: "bankCode", label: "Banco" },
  { key: "accountType", label: "Tipo de cuenta" },
  { key: "email", label: "Email" },
  { key: "groupLeader", label: "Grupo" },
];

// Vista previa del recálculo, en dos pasos: `readPayrollRecalc` lee lo que
// hace falta y `buildPayrollRecalc` arma la vista previa sin leer nada, así
// elegir qué anticipos y bonos se aplican no vuelve a leer. `planPayrollRecalc`
// hace los dos, con la elección por defecto.
//
// Trae las jornadas vigentes de los ciclos de la nómina y de los que se
// agregan, de las labores que abarca después del cambio (`inRecalcScope`),
// menos lo que se saca, y las compara con lo guardado: ediciones o días
// nuevos, trabajadores nuevos con jornadas (entran con el reparto completo,
// como al generar, salvo quienes se sacaron de la nómina, `removedWorkerKeys`,
// que quedan en `keptOutWorkers`), anticipos o bonos cargados después, datos de cuenta o
// grupo que cambiaron en la ficha, y el nombre, la faena, la subfaena y el
// período de cada ciclo (`cycleChanges`, ver `withLiveNames` y
// `withPaidPeriods`). Si el bruto de alguien baja, lo ya descontado se
// re-encaja y lo que no cabe vuelve al mismo anticipo; quien se queda sin
// jornadas sale.
//
// `cycles`, `faenas`, `subfaenas` y `workers` son las listas ya cargadas en
// pantalla; `removed` y `added`, lo que cambia en los ciclos (ver
// `cycleEditDiff`, src/utils/payrollCycles.js). Tira si el cambio deja la
// nómina sin ciclos o sin nadie: para eso se elimina la nómina.
//
// `onProgress(paso, hechos, total)` avisa el paso en curso: "workdays" (los
// ciclos leídos de cuántos) y "advances". `today` ("YYYY-MM-DD") es el día en
// que se recalcula, contra el que se mira la fecha de inicio de cada anticipo
// o bono.
export async function readPayrollRecalc(
  payroll,
  {
    cycles = [],
    faenas = [],
    subfaenas = [],
    workers = [],
    removed = new Map(),
    added = new Map(),
    onProgress,
    today = localIsoDate(),
  } = {},
) {
  const items = payroll.items || [];
  const cycleDetails = payroll.cycleDetails || [];

  const scope = removed.size || added.size
    ? cycleScopeAfterEdit({
        cycleDetails,
        cycleIds: payroll.cycleIds,
        cycleLabels: payroll.cycleLabels,
        removed,
        added,
        cycles,
        faenas,
        subfaenas,
      })
    : null;
  if (scope && scope.cycleIds.length === 0) {
    throw new Error("Eso deja la nómina sin ciclos: para sacar todo, elimina la nómina.");
  }
  const addedIds = new Set(scope?.addedCycleIds || []);
  const recalcCycleIds = [...(payroll.cycleIds || cycleDetails.map((c) => c.id)), ...addedIds];

  // Lo etiquetado con esta nómina, más lo pendiente de las labores que abarca
  // después del cambio. Lo que se dejó afuera al generarla o al agregarle
  // cosas no vuelve a entrar solo. Lo sacado se separa: si está etiquetado con
  // la nómina, se suelta.
  const alcance = payrollLaborScope(scope ? scope.cycleDetails : cycleDetails);
  const current = [];
  const released = [];
  onProgress?.("workdays", 0, recalcCycleIds.length);
  // De las copias por ciclo puestas al día al tiro (`fresh`), como al generar:
  // lo que cambió, lo eliminado y el conteo de los ciclos, sin releerlos.
  const wds = await listCycleWorkdays(recalcCycleIds, { fresh: true });
  onProgress?.("workdays", recalcCycleIds.length, recalcCycleIds.length);
  for (const wd of wds) {
    if (isRemovedFromPayroll(wd, removed)) {
      if (wd.payrollId === payroll.id) released.push(wd);
    } else if (inRecalcScope(wd, payroll.id, alcance)) {
      current.push(wd);
    }
  }

  // Los ciclos como están ahora: la copia de la pantalla, con los que no
  // conocen la labor de alguna jornada releídos (`withFreshCycles`).
  const liveCycles = await withFreshCycles(cycles, current);
  const laborTypeById = new Map();
  for (const cycle of liveCycles.filter((c) => recalcCycleIds.includes(c.id))) {
    for (const labor of cycle.labors || []) laborTypeById.set(labor.id, labor.type);
  }

  const aggregates = aggregateWorkerAmounts(current, laborTypeById);
  const freshByKey = new Map(aggregates.map((a) => [a.workerId || a.rut, a]));
  const existingByKey = new Map(items.map((it) => [it.workerId || it.rut, it]));
  const rutOf = currentRutResolver(workers);
  const claveDe = (x) => rutOf(x.rut, x.workerId);

  // Trabajadores con jornadas en estos ciclos que todavía no están en la
  // nómina: entran todos, también quien suma $0, igual que al generar. Quien
  // se sacó de la nómina no vuelve.
  const removedKeys = new Set(payroll.removedWorkerKeys || []);
  const outside = aggregates.filter((a) => !existingByKey.has(a.workerId || a.rut));
  const newWorkerAggs = outside.filter((a) => !isRemovedWorker(a, removedKeys));
  const keptOutAggs = outside.filter((a) => isRemovedWorker(a, removedKeys));

  // Anticipos y bonos pendientes de todos los involucrados: uno creado
  // después de generar la nómina se ofrece acá, igual que al armarla.
  const allIds = [...items.map(claveDe), ...newWorkerAggs.map(claveDe)];
  onProgress?.("advances");
  const pendingAdvances = allIds.length ? await listPendingForWorkers(allIds) : [];

  // Lo que la nómina ya descuenta, de quienes hay que re-encajar: los
  // anticipos se leen solo de quienes cambian.
  const appliedByAdvance = await readPayrollApplications(
    payroll.id,
    items
      .filter((it) => recalcNeedsRefit(it, freshByKey.get(it.workerId || it.rut)))
      .flatMap((it) => it.advanceIds || []),
  );

  return {
    payroll,
    faenas,
    subfaenas,
    workers,
    today,
    scope,
    addedIds,
    recalcCycleIds,
    current,
    released,
    liveCycles,
    freshByKey,
    newWorkerAggs,
    keptOutAggs,
    pendingAdvances,
    appliedByAdvance,
  };
}

const byNameAndDate = (a, b) => a.name.localeCompare(b.name, "es") || String(a.date).localeCompare(String(b.date));

// La vista previa del recálculo, desde lo que leyó `readPayrollRecalc`, sin
// leer nada. Devuelve `empty: true` si no hay nada que cambiar.
//
// Cada anticipo o bono pendiente que la nómina todavía no aplica a alguien que
// queda en ella es una opción (`advanceChoices`), y se aplica salvo que su id
// esté en `declined`. Sin `declined`, quedan sin aplicar los que la nómina
// dejó fuera antes y los que no llegan a su fecha de inicio (`holdReasonOf`).
// Lo que se decide queda en `skippedAdvanceIds`: lo que no se aplica se
// suma, salvo lo que solo espera su fecha, y lo que se aplica sale.
export function buildPayrollRecalc(inputs, { declined = null } = {}) {
  const {
    payroll,
    faenas,
    subfaenas,
    workers,
    today,
    scope,
    addedIds,
    recalcCycleIds,
    current,
    released,
    liveCycles,
    freshByKey,
    newWorkerAggs,
    keptOutAggs = [],
    pendingAdvances,
    appliedByAdvance,
  } = inputs;
  const items = payroll.items || [];
  const cycleDetails = payroll.cycleDetails || [];
  const skipped = skippedIdsOf(payroll);
  const workerByKey = (key) => workers.find((w) => w.id === key) || workers.find((w) => w.rut === key);

  const advancesByKey = new Map();
  for (const adv of pendingAdvances) {
    // Un anticipo que esta nómina entrega no se descuenta en ella.
    if (adv.payoutPayrollId === payroll.id) continue;
    const key = adv.workerId || adv.workerRut;
    const e = advancesByKey.get(key) || { anticipos: [], bonos: [] };
    if (advanceSign(adv) > 0) e.bonos.push(adv);
    else e.anticipos.push(adv);
    advancesByKey.set(key, e);
  }

  // Primero se achica: quien se quedó sin jornadas sale, y a quien sigue se
  // le re-encaja lo ya descontado en su bruto nuevo.
  const {
    patches,
    leaving: leavingWorkers,
    leavingKeys,
    advanceTargets: refitTargets,
    amountChanges,
  } = planRecalcExisting({ items, freshByKey, appliedByAdvance });

  // Las opciones: lo pendiente que la nómina todavía no le aplica a cada uno
  // de los que quedan y de los que entran.
  const advanceChoices = [];
  const offer = (adv, { key, name }) => {
    if (advanceRemaining(adv) <= 0) return;
    const bono = advanceSign(adv) > 0;
    advanceChoices.push({
      advanceId: adv.id,
      key,
      name,
      kind: bono ? "bono" : "anticipo",
      date: adv.date || "",
      note: adv.note || "",
      amount: Math.round(bono ? advanceRemaining(adv) : advanceDueNow(adv)),
      applyFrom: adv.applyFrom || "",
      reason: holdReasonOf(adv, { skipped, today }),
    });
  };
  for (const it of items) {
    const key = it.workerId || it.rut;
    if (leavingKeys.has(key)) continue;
    const already = new Set(it.advanceIds || []);
    const adv = advancesByKey.get(key) || { anticipos: [], bonos: [] };
    for (const a of [...adv.bonos, ...adv.anticipos]) {
      if (!already.has(a.id)) offer(a, { key, name: it.name || it.rut });
    }
  }
  for (const a of newWorkerAggs) {
    const key = a.workerId || a.rut;
    const name = (workerByKey(key) || workers.find((x) => x.id === a.rut))?.name || "(sin nombre)";
    const adv = advancesByKey.get(key) || { anticipos: [], bonos: [] };
    for (const x of [...adv.bonos, ...adv.anticipos]) offer(x, { key, name });
  }
  const declinedIds = new Set(declined ?? advanceChoices.filter((c) => c.reason).map((c) => c.advanceId));
  const applies = (a) => !declinedIds.has(a.id);

  const newAdvanceApplications = [];
  const profileChanges = [];
  const advanceChanges = [];
  const updatedByKey = new Map();
  const grownTargets = [];

  for (const it of items) {
    const key = it.workerId || it.rut;
    if (leavingKeys.has(key)) continue;
    const fresh = freshByKey.get(key);
    const newGross = Math.round(fresh?.total || 0);
    let patch = patches.get(key) || null;

    // Anticipos y bonos de alguien que YA está en la nómina, sobre lo que
    // quedó después del re-encaje: los nuevos que se aplican, y lo que crecen
    // los que ya le descuenta si el bruto los había limitado
    // (`advanceTopUps`). La base arranca de lo que ya se le descontó y
    // acreditó (caso incremental de `allocateAdvances`).
    const advForWorker = advancesByKey.get(key) || { anticipos: [], bonos: [] };
    const existingAdvIds = new Set(it.advanceIds || []);
    const isNew = (a) => !existingAdvIds.has(a.id) && advanceRemaining(a) > 0 && applies(a);
    const newAnticipos = advForWorker.anticipos.filter(isNew);
    const newBonos = advForWorker.bonos.filter(isNew);
    const base = patch || it;
    const topUps = advanceTopUps({
      item: it,
      applied: base.anticipoApplications || [],
      anticipos: advForWorker.anticipos,
      payrollId: payroll.id,
    });
    if (newAnticipos.length || newBonos.length || topUps.length) {
      const reparto = allocateAdvances({
        gross: newGross,
        anticipos: newAnticipos,
        bonos: newBonos,
        alreadyAdvanced: Number(base.advance) || 0,
        alreadyBonused: Number(base.bonus) || 0,
        payout: payoutOf(base),
        topUps,
      });
      if (reparto.anticiposTotal > 0 || reparto.bonosTotal > 0) {
        patch = withAddedAdvances(base, reparto);
        newAdvanceApplications.push(...reparto.anticipoApplications, ...reparto.bonoApplications);
        grownTargets.push(...topUpTargets(base, reparto.topUpApplications));
        const grownTotal = reparto.topUpApplications.reduce((s, x) => s + x.amount, 0);
        advanceChanges.push({
          key,
          rut: it.rut,
          name: it.name,
          addedAnticipoTotal: reparto.anticiposTotal,
          grownAnticipoTotal: grownTotal,
          addedBonoTotal: reparto.bonosTotal,
          oldNet: Math.round(Number(it.amount) || 0),
          newNet: reparto.amount,
        });
      }
    }

    const w = workerByKey(key);
    if (w) {
      const live = liveProfileOf(w);
      const changedFields = PROFILE_FIELDS.filter(({ key: f }) => String(it[f] ?? "") !== String(live[f] ?? "")).map(
        ({ key: f, label }) => ({ field: f, label, old: it[f], new: live[f] }),
      );
      if (changedFields.length) {
        profileChanges.push({ key, rut: it.rut, name: it.name, fields: changedFields });
        patch = { ...(patch || it), ...live };
      }
    }

    if (patch) updatedByKey.set(key, patch);
  }

  // El monto final de cada anticipo: el del re-encaje, o el que creció.
  const targetById = new Map(refitTargets.map((t) => [t.advanceId, t]));
  for (const t of grownTargets) targetById.set(t.advanceId, t);
  const advanceTargets = [...targetById.values()];
  // El neto de "Montos actualizados" es el final, con lo que crecieron o se
  // aplicaron los anticipos y bonos.
  for (const change of amountChanges) {
    const finalItem = updatedByKey.get(change.key);
    if (finalItem) change.newNet = Math.round(Number(finalItem.amount) || 0);
  }

  const newWorkerItems = [];
  const newWorkers = [];
  for (const a of newWorkerAggs) {
    const key = a.workerId || a.rut;
    const w = workerByKey(key) || workers.find((x) => x.id === a.rut);
    const bd = w?.bankDetails || [];
    const grossInt = Math.round(a.total);
    const byCycle = {};
    for (const [cid, amt] of Object.entries(a.byCycle)) byCycle[cid] = Math.round(amt);
    const adv = advancesByKey.get(key) || { anticipos: [], bonos: [] };
    // Mismo reparto que al armar la nómina: bonos primero, anticipos después
    // topeados por bruto + bonos.
    const reparto = allocateAdvances({ gross: grossInt, anticipos: adv.anticipos.filter(applies), bonos: adv.bonos.filter(applies) });
    const { anticipoApplications, bonoApplications, anticiposTotal, bonosTotal } = reparto;
    const advanceApplications = [...anticipoApplications, ...bonoApplications];
    newAdvanceApplications.push(...advanceApplications);

    const item = {
      rut: a.rut,
      workerId: a.workerId || a.rut,
      paymentRut: bd[0] || a.rut,
      paymentName: w?.paymentName || "",
      name: w?.name || "(sin nombre)",
      accountNumber: payableAccountNumber(bd[1], bd[3]),
      bankCode: bd[3] || "",
      accountType: bd[2] != null ? Number(bd[2]) : 3,
      email: w?.email || "",
      groupLeader: normalizeLeader(w?.groupLeader?.[0]),
      grossAmount: grossInt,
      advance: anticiposTotal,
      bonus: bonosTotal,
      advanceNote: advanceNote(reparto),
      advanceIds: advanceApplications.map((x) => x.advanceId),
      advanceApplications,
      anticipoApplications,
      bonoApplications,
      anticiposTotal,
      bonosTotal,
      adelantosTotal: 0,
      amount: Math.max(0, grossInt - anticiposTotal + bonosTotal),
      byCycle,
      workdayIds: a.workdayIds || [],
    };
    newWorkerItems.push(item);
    newWorkers.push({ key, rut: a.rut, name: item.name, gross: grossInt, advance: anticiposTotal, bonus: bonosTotal, net: item.amount });
  }

  const mergedItems = [
    ...items.filter((it) => !leavingKeys.has(it.workerId || it.rut)).map((it) => updatedByKey.get(it.workerId || it.rut) || it),
    ...newWorkerItems,
  ];
  // Quienes se sacaron de la nómina y tienen jornadas pendientes en ella: no
  // vuelven, y la vista previa lo dice.
  const keptOutWorkers = keptOutAggs
    .map((a) => {
      const key = a.workerId || a.rut;
      const name = (workerByKey(key) || workers.find((x) => x.id === a.rut))?.name || a.rut;
      return { key, rut: a.rut, name, gross: Math.round(a.total) };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  if (scope && mergedItems.length === 0) {
    throw new Error("Eso deja la nómina sin nadie: para sacar todo, elimina la nómina.");
  }

  // Cada opción, con lo que se le aplica: un anticipo elegido puede quedar
  // en $0 si el bruto no alcanza.
  const appliedById = new Map();
  for (const x of newAdvanceApplications) appliedById.set(x.advanceId, (appliedById.get(x.advanceId) || 0) + x.amount);
  const choices = advanceChoices
    .map((c) => ({ ...c, chosen: !declinedIds.has(c.advanceId), applied: appliedById.get(c.advanceId) || 0 }))
    .sort(byNameAndDate);
  const skippedAdvanceIds = nextSkippedIds(payroll.skippedAdvanceIds, {
    add: choices.filter((c) => !c.chosen && c.reason !== "deferred").map((c) => c.advanceId),
    remove: choices.filter((c) => c.chosen).map((c) => c.advanceId),
  });

  // Los ciclos quedan con sus nombres vigentes (ciclo, faena y subfaena) y con
  // el período de los días que la nómina paga después del recálculo: crece con
  // un día nuevo y se achica si sale uno.
  const paidIds = new Set(mergedItems.flatMap((it) => it.workdayIds || []));
  const prevDetails = scope ? scope.cycleDetails : cycleDetails;
  const nextCycleDetails = withPaidPeriods(
    withLiveNames(prevDetails, { cycles: liveCycles, faenas, subfaenas }),
    current.filter((wd) => paidIds.has(wd.id)),
  );
  // Un ciclo que entra no tiene un antes con qué compararse.
  const cycleChanges = cycleDetailChanges(prevDetails.filter((cd) => !addedIds.has(cd.id)), nextCycleDetails);
  const finalIds = scope ? scope.cycleIds : recalcCycleIds;
  const prevLabels = scope ? scope.cycleLabels : payroll.cycleLabels || [];
  const labelById = new Map(nextCycleDetails.map((cd) => [cd.id, cd.label]));
  const nextCycleLabels = finalIds.map((id, i) => labelById.get(id) || prevLabels[i] || id);

  const empty =
    !scope &&
    !released.length &&
    !amountChanges.length &&
    !profileChanges.length &&
    !newWorkers.length &&
    !advanceChanges.length &&
    !choices.length &&
    !leavingWorkers.length &&
    !cycleChanges.length;

  return {
    empty,
    amountChanges,
    profileChanges,
    advanceChanges,
    advanceChoices: choices,
    skippedAdvanceIds,
    newWorkers,
    leavingWorkers,
    keptOutWorkers,
    mergedItems,
    // Todo lo que el recálculo miró: lo que queda en la nómina se etiqueta y
    // el resto que estaba etiquetado con ella se suelta.
    workdays: [...current, ...released],
    releasedCount: released.length,
    newAdvanceApplications,
    advanceTargets,
    pendingAdvances,
    scope,
    cycleDetails: nextCycleDetails,
    cycleLabels: nextCycleLabels,
    cycleChanges,
    // Los ciclos que entran, con la forma del snapshot.
    addedSnapshotCycles: nextCycleDetails
      .filter((cd) => addedIds.has(cd.id))
      .map((cd) => snapshotCycleOf(cd, liveCycles.find((c) => c.id === cd.id))),
    // Las labores y los precios del día vigentes de los ciclos que quedan,
    // para el snapshot (`withLiveLabors`).
    cycleLabors: liveCycles
      .filter((c) => finalIds.includes(c.id))
      .map((c) => ({ id: c.id, ...snapshotLaborsOf(c) })),
  };
}

// La vista previa del recálculo en un paso (`readPayrollRecalc` y
// `buildPayrollRecalc`), con `declined` si se pasa.
export async function planPayrollRecalc(payroll, { declined = null, ...opts } = {}) {
  return buildPayrollRecalc(await readPayrollRecalc(payroll, opts), { declined });
}

// Guarda una vista previa de `planPayrollRecalc`. Mismo orden que "Generar":
// primero el documento de la nómina (con sus ciclos después del cambio, con
// sus nombres y su período al día), después las jornadas, los anticipos y el
// snapshot. `onProgress(paso, hechas, total)` avisa el paso en curso:
// "payroll", "untag" y "tag" (las jornadas, cuántas van), "advances" y
// "snapshot".
export async function applyPayrollRecalc(payrollId, plan, onProgress) {
  onProgress?.("payroll");
  const p = await payrollsService.getById(payrollId);
  if (!p) throw new Error("Nómina no encontrada");
  assertEditable(p, "recalcular");
  const {
    mergedItems: items,
    workdays = [],
    advanceTargets = [],
    newAdvanceApplications = [],
    pendingAdvances = [],
    scope = null,
    cycleDetails = null,
    cycleLabels = null,
    cycleChanges = [],
    addedSnapshotCycles = [],
    cycleLabors = [],
    skippedAdvanceIds = null,
  } = plan;

  const aggregates = recalcPayrollAggregates(items);
  const cyclesChanged = !!scope || cycleChanges.length > 0;
  const nextDetails = cyclesChanged ? cycleDetails || scope?.cycleDetails || null : null;
  const nextLabels = cyclesChanged ? cycleLabels || scope?.cycleLabels || null : null;
  // Lo que la nómina deja fuera, si la elección lo cambió.
  const skippedChanged =
    skippedAdvanceIds && [...skippedAdvanceIds].sort().join(",") !== [...(p.skippedAdvanceIds || [])].sort().join(",");
  await payrollsService.update(payrollId, {
    ...aggregates,
    ...(skippedChanged ? { skippedAdvanceIds } : {}),
    ...(scope ? { cycleIds: scope.cycleIds } : {}),
    ...(nextLabels ? { cycleLabels: nextLabels } : {}),
    ...(nextDetails ? { cycleDetails: nextDetails } : {}),
  });
  // Se etiqueta exactamente lo que contiene la nómina y se suelta lo que le
  // quedó etiquetado sin estar en ningún item: lo sacado, las jornadas de
  // quien salió y las de $0 de quien nunca entró. Solo se escriben las
  // jornadas que cambian: lo que ya tiene la etiqueta de la nómina no se
  // toca, así las copias de jornadas de cada navegador no lo vuelven a bajar.
  const enNomina = new Set(items.flatMap((it) => it.workdayIds || []));
  await untagWorkdaysFromPayroll(
    workdays.filter((wd) => !enNomina.has(wd.id) && wd.payrollId === payrollId).map((wd) => wd.id),
    (done, total) => onProgress?.("untag", done, total),
  );
  await tagWorkdaysWithPayroll(
    workdays.filter((wd) => enNomina.has(wd.id) && wd.payrollId !== payrollId).map((wd) => wd.id),
    payrollId,
    (done, total) => onProgress?.("tag", done, total),
  );
  // Primero se achica lo ya aplicado y después se aplica lo nuevo: son
  // anticipos distintos (lo nuevo excluye lo que la nómina ya tenía).
  onProgress?.("advances");
  if (advanceTargets.length) await setPayrollAdvanceAmounts(payrollId, advanceTargets);
  if (newAdvanceApplications.length) await applyAdvancesToPayroll(newAdvanceApplications, payrollId);

  const nuevos = new Set(newAdvanceApplications.map((x) => x.advanceId));
  onProgress?.("snapshot");
  await syncSnapshotAfterRecalc(payrollId, {
    items,
    aggregates,
    workdays: workdays.filter((wd) => enNomina.has(wd.id)).map(snapshotWorkdayOf),
    newAdvances: pendingAdvances.filter((a) => nuevos.has(a.id)).map(snapshotAdvanceOf),
    cycleIds: scope ? scope.cycleIds : null,
    cycleDetails: nextDetails,
    addedCycles: addedSnapshotCycles,
    cycleLabors,
  });
  return aggregates;
}
