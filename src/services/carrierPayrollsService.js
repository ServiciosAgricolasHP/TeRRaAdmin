import { createAdditiveService } from "./firestoreBase";
import { createSyncedList } from "./syncedList";
import { signerName } from "./signer";
import { newAbonoId, paymentsService } from "./transportsService";
import { auth } from "../firebase";
import { applyCarrierPayment, carrierPayrollProgress } from "../utils/carrierPayment";
import { fmtCurrency } from "../utils/format";
import { newestFirst } from "../utils/syncedList";
import { toTitleName, unshout } from "../utils/textCase";

// Las nóminas de transporte: un pago a varios transportistas, con el archivo
// del banco de las filas que van por transferencia. Cada fila guarda a quién se
// le paga, cuánto y, cuando se paga, sobre qué resúmenes aterrizó su plata
// (`applications`, el reparto de `utils/carrierPayment.js`).
//
// Las filas de cheque no entran al archivo del banco y se marcan pagadas por su
// cuenta, igual que el efectivo de una nómina de trabajadores.
export const CARRIER_PAYROLLS = "carrierPayrolls";

export const PAYMENT_METHODS = [
  { value: "bank", label: "Transferencia" },
  { value: "cheque", label: "Cheque" },
];

export const methodLabel = (m) => PAYMENT_METHODS.find((x) => x.value === m)?.label || m || "";

export const carrierPayrollsService = createAdditiveService("carrierPayroll", CARRIER_PAYROLLS);

// La lista se lee entera una vez por semana en cada navegador, o cuando el
// conteo no calza con la copia (se eliminó una en otro equipo), y entre medio
// se pone al día con lo que cambió. Las escrituras de este equipo la corrigen
// en su lugar (`createAdditiveService`).
//
// Sin orden en la consulta: un `orderBy` deja afuera las que no tienen ese
// campo. Se entregan de la más nueva a la más vieja (`newestFirst`).
const carrierPayrollsList = createSyncedList(carrierPayrollsService, {
  syncKey: "carrierPayrolls.sync",
  fullEveryDays: 7,
  checkCount: true,
});

// La lista y cuántas lecturas costó (0 si salió de la copia).
export async function syncCarrierPayrolls(opts) {
  const { data, reads } = await carrierPayrollsList.sync(opts);
  return { data: newestFirst(data), reads };
}

export const listCarrierPayrolls = async (opts) => (await syncCarrierPayrolls(opts)).data;

const money = (v) => Math.max(0, Math.round(Number(v) || 0));

// Una fila como se guarda: el transportista, cómo se le paga y cuánto. En una
// fila de transferencia va el detalle de la cuenta tal como estaba en la ficha
// al generar la nómina, porque el archivo del banco se arma con eso y la ficha
// puede cambiar después; en una de cheque, el banco, el número y la fecha, que
// son solo registro.
//
// `paymentIds` nombra los resúmenes que la fila paga cuando se eligieron
// algunos; vacío significa toda la deuda del transportista.
function normalizeItem(item) {
  const method = item.method === "cheque" ? "cheque" : "bank";
  const base = {
    carrierId: item.carrierId,
    carrierName: item.carrierName || "",
    method,
    paymentIds: [...(item.paymentIds || [])],
    pending: money(item.pending),
    amount: money(item.amount),
    paidAt: null,
    paidBy: null,
    applications: [],
  };
  if (method === "cheque") {
    return {
      ...base,
      cheque: {
        bankCode: item.cheque?.bankCode || "",
        chequeNumber: String(item.cheque?.chequeNumber || "").trim(),
        dueDate: item.cheque?.dueDate || null,
      },
    };
  }
  const bank = item.bank || {};
  return {
    ...base,
    bank: {
      holderRut: bank.holderRut || "",
      holderName: bank.holderName || "",
      bankCode: bank.bankCode || "",
      accountType: Number(bank.accountType) || 0,
      accountNumber: bank.accountNumber || "",
      email: bank.email || "",
    },
  };
}

// Revisa una fila antes de guardarla. El monto en cero no se paga y nunca pasa
// de lo que se debe —lo que suman los resúmenes que paga—, y una fila de
// transferencia sin cuenta no puede entrar al archivo del banco: quien no tiene
// datos bancarios se paga con cheque.
function assertItem(item) {
  if (!item.carrierId) throw new Error("Falta el transportista de una fila");
  if (item.amount <= 0) throw new Error(`El monto de ${item.carrierName || "una fila"} tiene que ser mayor a 0`);
  if (item.amount > item.pending) {
    throw new Error(`${item.carrierName || "Un transportista"}: no se puede pagar más de lo que se debe`);
  }
  if (item.method === "bank" && !(item.bank.accountNumber && item.bank.bankCode && item.bank.holderRut)) {
    throw new Error(`${item.carrierName || "Un transportista"} no tiene datos bancarios: págale con cheque o complétalos en su ficha`);
  }
}

// Los totales salen de las filas, no del llamador: son denormalizaciones y
// tienen que decir lo mismo que la nómina que las guarda.
function totalsOf(items) {
  const sum = (m) => items.filter((it) => it.method === m).reduce((s, it) => s + it.amount, 0);
  return {
    total: items.reduce((s, it) => s + it.amount, 0),
    bankTotal: sum("bank"),
    chequeTotal: sum("cheque"),
    carrierCount: items.length,
  };
}

// Guarda una nómina pendiente. `format` es el formato del archivo del banco
// configurado al generarla, como registro: las descargas usan el configurado al
// descargar. `fortnightIds` dice de qué quincenas salió, referencial.
export async function createCarrierPayroll({
  name,
  periodFrom = null,
  periodTo = null,
  items = [],
  fortnightIds = [],
  format = "",
  notes = "",
}) {
  const title = toTitleName(String(name || "").trim());
  if (!title) throw new Error("La nómina necesita un nombre");
  const rows = items.map(normalizeItem);
  if (rows.length === 0) throw new Error("La nómina necesita al menos un transportista");
  for (const row of rows) assertItem(row);
  if (new Set(rows.map((r) => r.carrierId)).size !== rows.length) {
    throw new Error("Un transportista aparece dos veces: la nómina lleva una sola fila por transportista");
  }
  return carrierPayrollsService.create({
    name: title,
    periodFrom: periodFrom || null,
    periodTo: periodTo || null,
    items: rows,
    ...totalsOf(rows),
    fortnightIds: [...fortnightIds],
    format,
    notes: unshout(String(notes || "").trim()),
    status: "pending",
    bankPaidAt: null,
    bankPaidBy: null,
    paidAt: null,
    paidBy: null,
    updatedByName: signerName(),
  });
}

// Una nómina pagada no se elimina: su reparto ya cerró resúmenes y abonó en
// otros. Primero se revierte el pago.
export async function deleteCarrierPayroll(id) {
  const before = await carrierPayrollsService.getById(id);
  if (!before) return;
  if (before.status === "paid" || before.bankPaidAt) {
    throw new Error("La nómina ya pagó: revierte el pago antes de eliminarla");
  }
  await carrierPayrollsService.remove(id);
}

const uid = () => auth.currentUser?.uid || null;
const nowIso = () => new Date().toISOString();

// La fila del transportista dentro de la nómina. Hay una sola por
// transportista: el reparto lee sus resúmenes, y dos filas abonarían dos veces
// sobre los mismos.
const rowOf = (items, carrierId) => (items || []).find((it) => it.carrierId === carrierId);

const withRow = (items, carrierId, patch) =>
  items.map((it) => (it.carrierId === carrierId ? { ...it, ...patch } : it));

// El estado de la nómina sale de sus filas: pagada cuando están todas, y con la
// marca de las transferencias cuando salieron todas las de banco. Las marcas no
// se vuelven a escribir si ya están, y se borran si una fila vuelve atrás.
function statePatch(items, before) {
  const { allPaid, bankPaid } = carrierPayrollProgress(items);
  const patch = { status: allPaid ? "paid" : "pending" };
  if (bankPaid !== !!before.bankPaidAt) {
    patch.bankPaidAt = bankPaid ? nowIso() : null;
    patch.bankPaidBy = bankPaid ? uid() : null;
  }
  if (allPaid !== !!before.paidAt) {
    patch.paidAt = allPaid ? nowIso() : null;
    patch.paidBy = allPaid ? uid() : null;
  }
  return patch;
}

// Reparte el monto de una fila sobre los resúmenes que paga, del más antiguo al
// más nuevo: escribe un abono en cada uno y marca pagados los que cubre enteros.
// El abono va antes que la marca, porque un resumen pagado está congelado, y
// lleva el id de la nómina y el suyo propio para que revertir saque exactamente
// esos y no los que se cargaron a mano.
//
// Devuelve las aplicaciones con el id de cada abono, que es lo que se guarda en
// la fila.
async function applyRowPayment(payroll, row) {
  const summaries = await paymentsService.listByCarrier(row.carrierId);
  // Una fila que nombra resúmenes paga solo esos; una que no, toda la deuda del
  // transportista.
  const ids = row.paymentIds || [];
  const scope = ids.length > 0 ? summaries.filter((p) => ids.includes(p.id)) : summaries;
  const { applications, leftover } = applyCarrierPayment(row.amount, scope);
  if (leftover > 0) {
    throw new Error(
      `A ${row.carrierName || "este transportista"} le sobran ${fmtCurrency(leftover)}: ya no debe lo que la nómina le paga. Revisa sus resúmenes.`,
    );
  }
  const applied = [];
  for (const app of applications) {
    const abonoId = newAbonoId();
    await paymentsService.addAbono(app.paymentId, {
      id: abonoId,
      amount: app.amount,
      notes: `Nómina de transporte: ${payroll.name}`,
      carrierPayrollId: payroll.id,
    });
    // Cierra el resumen que el pago cubrió entero, junto con sus vueltas.
    if (app.kind === "settle") await paymentsService.markPaid(app.paymentId);
    applied.push({ ...app, abonoId });
  }
  return applied;
}

// Guarda la fila recién pagada antes de seguir con la próxima: la plata ya se
// movió en los resúmenes, y un corte a mitad no puede dejarla sin registro.
async function saveRowPaid(payroll, items, carrierId, patch) {
  const next = withRow(items, carrierId, patch);
  await carrierPayrollsService.update(payroll.id, {
    items: next,
    ...statePatch(next, payroll),
    updatedByName: signerName(),
  });
  return next;
}

// Paga las transferencias que falten, una fila a la vez. `onRowPaid` recibe
// cada fila apenas su plata se movió, para el avance en pantalla.
export async function payBankRows(payrollId, { onRowPaid } = {}) {
  const payroll = await carrierPayrollsService.getById(payrollId);
  if (!payroll) throw new Error("Nómina no encontrada");
  const pending = carrierPayrollProgress(payroll.items).bankPending;
  if (pending.length === 0) throw new Error("Esta nómina no tiene transferencias pendientes");
  let items = payroll.items;
  for (const row of pending) {
    const applications = await applyRowPayment(payroll, row);
    items = await saveRowPaid(payroll, items, row.carrierId, { paidAt: nowIso(), paidBy: uid(), applications });
    onRowPaid?.(row);
  }
  return items;
}

// Marca entregado el cheque de una fila, con el banco, el número y la fecha que
// quedan como registro.
export async function payChequeRow(payrollId, carrierId, cheque = {}) {
  const payroll = await carrierPayrollsService.getById(payrollId);
  if (!payroll) throw new Error("Nómina no encontrada");
  const row = rowOf(payroll.items, carrierId);
  if (!row) throw new Error("La fila no está en la nómina");
  if (row.method !== "cheque") throw new Error("La fila no se paga con cheque");
  if (row.paidAt) throw new Error("La fila ya está pagada");
  const applications = await applyRowPayment(payroll, row);
  return saveRowPaid(payroll, payroll.items, carrierId, {
    paidAt: nowIso(),
    paidBy: uid(),
    applications,
    cheque: {
      bankCode: cheque.bankCode || row.cheque?.bankCode || "",
      chequeNumber: String(cheque.chequeNumber || row.cheque?.chequeNumber || "").trim(),
      dueDate: cheque.dueDate || row.cheque?.dueDate || null,
    },
  });
}

// Deshace el pago de una fila: reabre los resúmenes que cerró y saca los abonos
// que escribió, en el orden inverso al del pago. Lo que ya no está se saltea,
// así reintentar después de un corte termina el trabajo en vez de fallar.
export async function revertCarrierPayrollRow(payrollId, carrierId) {
  const payroll = await carrierPayrollsService.getById(payrollId);
  if (!payroll) throw new Error("Nómina no encontrada");
  const row = rowOf(payroll.items, carrierId);
  if (!row) throw new Error("La fila no está en la nómina");
  if (!row.paidAt) throw new Error("La fila no está pagada");
  for (const app of [...(row.applications || [])].reverse()) {
    const summary = await paymentsService.getById(app.paymentId);
    if (!summary) continue;
    // La marca de pagado primero: un resumen pagado no deja tocar sus abonos.
    if (summary.status === "paid") await paymentsService.revertPaid(app.paymentId);
    if (app.abonoId && (summary.abonos || []).some((a) => a.id === app.abonoId)) {
      await paymentsService.removeAbono(app.paymentId, app.abonoId);
    }
  }
  return saveRowPaid(payroll, payroll.items, carrierId, { paidAt: null, paidBy: null, applications: [] });
}

// La lista de adjuntos de la nómina (`services/attachments.js`): la cartola del
// banco, el comprobante. Es lo único que se escribe también en una nómina
// pagada, porque el comprobante llega justo cuando se paga.
export async function setCarrierPayrollAttachments(id, attachments) {
  return carrierPayrollsService.update(id, { attachments, updatedByName: signerName() });
}

// Dónde van sus adjuntos (`services/attachments.js`).
export const carrierPayrollAttachments = {
  folder: CARRIER_PAYROLLS,
  save: (id, attachments) => setCarrierPayrollAttachments(id, attachments),
};
