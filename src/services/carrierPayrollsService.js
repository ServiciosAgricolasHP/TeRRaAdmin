import { createAdditiveService } from "./firestoreBase";
import { createSyncedList } from "./syncedList";
import { signerName } from "./signer";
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
function normalizeItem(item) {
  const method = item.method === "cheque" ? "cheque" : "bank";
  const base = {
    carrierId: item.carrierId,
    carrierName: item.carrierName || "",
    method,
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
// de lo que se debe, y una fila de transferencia sin cuenta no puede entrar al
// archivo del banco: quien no tiene datos bancarios se paga con cheque.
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
