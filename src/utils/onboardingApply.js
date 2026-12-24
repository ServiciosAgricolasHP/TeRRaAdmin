import { ACCOUNT_TYPE_RUT, accountTypeLabel, bankName, cleanAccountNumber, isCashBank, paymentFieldsOf, paymentOfForm, paysToOtherPerson } from "./banks";
import { dmyOf } from "./dates";
import { employmentError } from "./employment";
import { toProperName } from "./nameUtils";
import { normalizeLeader } from "./payroll";
import { formatRutForDisplay, normalizeRut } from "./rutUtils";
import { MARITAL_STATUSES, PERSONAL_DATA_FIELDS, SEXES, personalDataPatch } from "./workerPersonalData";

// "Aplicar a la ficha": lo que una ficha de ingreso (`onboardingForms`) le
// escribe al trabajador (`worker`) y el contrato que crea en `employments`.
// Una ficha nueva crea al trabajador con todo lo que trae. Con una ficha que ya
// existe, la oficina elige campo por campo qué se reemplaza.
//
// Antes de aplicarla, la oficina puede corregir lo que escribió la persona (un
// error de tipeo): las correcciones (`corrections`, `{ campo: valor }` con los
// valores de `worker`; la forma de pago, `bank: { bankDetails, paymentName }`)
// pisan lo escrito, y la ficha de ingreso las guarda aparte.

// Lo que escribe el formulario cuando la persona no sabe su AFP o su salud. No
// pasa a la ficha: la oficina lo completa.
export const UNKNOWN_VALUE = "No sabe";

// Los campos que se comparan, en el orden en que se muestran. `bank` es la
// forma de pago entera: `bankDetails` y el titular (`paymentName`).
export const APPLY_FIELDS = [
  { key: "name", label: "Nombre" },
  { key: "sex", label: "Sexo" },
  { key: "nationality", label: "Nacionalidad" },
  { key: "birthDate", label: "Fecha de nacimiento" },
  { key: "maritalStatus", label: "Estado civil" },
  { key: "address", label: "Dirección" },
  { key: "commune", label: "Comuna" },
  { key: "phone", label: "Teléfono" },
  { key: "email", label: "Correo" },
  { key: "pensionFund", label: "AFP" },
  { key: "healthInsurance", label: "Salud" },
  { key: "bank", label: "Forma de pago" },
];

const clean = (v) => String(v ?? "").trim().replace(/\s+/g, " ");
const known = (v) => (clean(v) === UNKNOWN_VALUE ? "" : clean(v));

// Lo que trae la ficha, con los nombres y los valores de `worker`, y con las
// correcciones de la oficina encima. "No sabe" queda vacío y el nombre, como
// nombre propio (`toProperName`).
export function incomingOf(form, corrections) {
  const out = { name: toProperName(form?.name), email: clean(form?.email) };
  for (const key of PERSONAL_DATA_FIELDS) out[key] = clean(form?.[key]);
  out.pensionFund = known(form?.pensionFund);
  out.healthInsurance = known(form?.healthInsurance);
  out.bankDetails = Array.isArray(form?.bankDetails) ? form.bankDetails : null;
  out.paymentName = clean(form?.paymentName);
  for (const [key, value] of Object.entries(corrections || {})) {
    if (key === "bank") {
      out.bankDetails = Array.isArray(value?.bankDetails) ? value.bankDetails : out.bankDetails;
      out.paymentName = clean(value?.paymentName);
    } else if (key === "name") {
      out.name = toProperName(value);
    } else if (key in out) {
      out[key] = clean(value);
    }
  }
  return out;
}

// Los campos que se corrigen a mano, fuera de la forma de pago.
const TEXT_KEYS = ["name", "email", ...PERSONAL_DATA_FIELDS];

// El formulario de corrección, con los campos de la ficha del trabajador:
// parte de lo que escribió la persona.
export function correctionDraftOf(form) {
  const incoming = incomingOf(form);
  const rut = normalizeRut(form?.rut);
  const draft = { rut };
  for (const key of TEXT_KEYS) draft[key] = incoming[key];
  return { ...draft, ...paymentFieldsOf(incoming.bankDetails, incoming.paymentName, rut) };
}

// Lo que cambió la oficina en el formulario de corrección (`draft`) respecto
// de lo que escribió la persona: `{ corrections, error }`, con `error` si la
// forma de pago corregida no se puede guardar. Se compara tal cual: una tilde
// o una mayúscula también es una corrección.
export function correctionsOf(form, draft) {
  const original = incomingOf(form);
  const rut = normalizeRut(form?.rut);
  const personal = personalDataPatch(draft);
  const corrections = {};
  for (const key of TEXT_KEYS) {
    const value = key === "name" ? toProperName(draft?.name) : key === "email" ? clean(draft?.email) : clean(personal[key]);
    if (value !== original[key]) corrections[key] = value;
  }
  const payment = paymentOfForm(draft || {}, rut);
  if (payment.error) return { corrections, error: payment.error };
  if (bankKey(payment.bankDetails, payment.paymentName, rut) !== bankKey(original.bankDetails, original.paymentName, rut)) {
    corrections.bank = payment;
  }
  return { corrections, error: "" };
}

// Para comparar nombres: sin tildes, mayúsculas ni espacios de más.
const plain = (v) => clean(v).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// La forma de pago como clave para comparar. En efectivo no importa el resto.
function bankKey(bankDetails, paymentName, rut) {
  if (!Array.isArray(bankDetails) || !bankDetails[3]) return "";
  const [payRut, number, type, code] = bankDetails;
  if (isCashBank(code)) return "cash";
  const holderRut = normalizeRut(payRut || rut);
  const holder = paysToOtherPerson(rut, holderRut) ? plain(paymentName) : "";
  return [holderRut, cleanAccountNumber(number), Number(type), code, holder].join("|");
}

// La forma de pago en palabras: "💵 Efectivo", o el banco, el tipo y el número,
// con el titular si la cuenta es de otra persona.
export function bankText(bankDetails, paymentName, rut) {
  if (!Array.isArray(bankDetails) || !bankDetails[3]) return "";
  const [payRut, number, type, code] = bankDetails;
  if (isCashBank(code)) return "💵 Efectivo";
  const parts = [bankName(code), accountTypeLabel(type)];
  if (Number(type) !== ACCOUNT_TYPE_RUT) parts.push(`N° ${number}`);
  let text = parts.join(" · ");
  if (paysToOtherPerson(rut, payRut)) text += ` · de ${paymentName || "otra persona"} (${formatRutForDisplay(payRut)})`;
  return text;
}

function shown(key, value) {
  if (!value) return "";
  if (key === "sex") return SEXES[value] || value;
  if (key === "maritalStatus") return MARITAL_STATUSES[value] || value;
  if (key === "birthDate") return dmyOf(value);
  return value;
}

// Una fila por campo, con lo que tiene la ficha del trabajador (`current`), lo
// que trae la ficha de ingreso con las correcciones (`incoming`) y si se toma
// por defecto (`take`):
// - trabajador nuevo: todo lo que trae;
// - trabajador que ya existe: lo que trae y es distinto, salvo el nombre si la
//   ficha ya tiene uno (es con el que calzan las nóminas y los archivos de las
//   empresas) y la oficina no lo corrigió. `choosable` dice si la oficina
//   puede cambiar la elección.
// Un campo corregido trae `corrected` y lo que escribió la persona
// (`original`). Un campo vacío en la ficha de ingreso (o "No sabe") nunca
// borra el de la ficha.
export function applyRows(form, worker, corrections) {
  const incoming = incomingOf(form, corrections);
  const written = incomingOf(form);
  const rut = normalizeRut(form?.rut);
  const workerRut = normalizeRut(worker?.rut || worker?.id || rut);
  return APPLY_FIELDS.map(({ key, label }) => {
    let next;
    let now;
    let same;
    let original;
    if (key === "bank") {
      const nextKey = bankKey(incoming.bankDetails, incoming.paymentName, rut);
      next = nextKey ? bankText(incoming.bankDetails, incoming.paymentName, rut) : "";
      now = worker ? bankText(worker.bankDetails, worker.paymentName, workerRut) : "";
      same = !!worker && nextKey === bankKey(worker.bankDetails, worker.paymentName, workerRut);
      original = bankText(written.bankDetails, written.paymentName, rut);
    } else {
      next = shown(key, incoming[key]);
      now = worker ? shown(key, clean(worker[key])) : "";
      same = !!worker && plain(incoming[key]) === plain(worker[key]);
      original = shown(key, written[key]);
    }
    const corrected = !!corrections && key in corrections;
    const empty = !next;
    const choosable = !!worker && !empty && !same;
    const take = !empty && !same && (!worker || key !== "name" || !now || corrected);
    return { key, label, current: now, incoming: next, original, corrected, empty, same, choosable, take };
  });
}

export const defaultTakes = (rows) => rows.filter((r) => r.take).map((r) => r.key);

// Los campos que se escriben en un trabajador que ya existe. Uno vacío no se
// escribe.
export function workerPatch(form, takes, corrections) {
  const incoming = incomingOf(form, corrections);
  const patch = {};
  for (const key of takes) {
    if (key === "bank") {
      if (!incoming.bankDetails) continue;
      patch.bankDetails = incoming.bankDetails;
      patch.paymentName = incoming.paymentName;
    } else if (key in incoming && incoming[key]) {
      patch[key] = incoming[key];
    }
  }
  return patch;
}

// El trabajador nuevo, como lo crea la ficha de TeRRa: sin QR, con el líder
// elegido al revisarla (`leader`, si hay), la forma de pago y los datos
// personales de la ficha de ingreso, con las correcciones. El id es el RUT.
export function newWorkerOf(form, corrections, leader = "") {
  const incoming = incomingOf(form, corrections);
  const name = normalizeLeader(leader);
  const doc = {
    rut: normalizeRut(form?.rut),
    name: incoming.name,
    email: incoming.email,
    groupLeader: name ? [name] : [],
    idQr: [],
    bankDetails: incoming.bankDetails,
    paymentName: incoming.paymentName,
  };
  for (const key of PERSONAL_DATA_FIELDS) doc[key] = incoming[key];
  return doc;
}

// El contrato que crea la contratación: con su empresa y su contraparte, desde
// la fecha de entrada hasta la de término.
export function hiringEmploymentOf(hiring, worker) {
  return {
    workerId: worker.id,
    workerRut: worker.rut || worker.id,
    workerName: worker.name || "",
    type: "contract",
    employerId: hiring.employerId,
    principalId: hiring.principalId || "",
    startDate: hiring.startDate,
    endDate: hiring.endDate || "",
    endReason: null,
    settlementStatus: null,
    notes: "",
  };
}

// Lo que escribe aplicar una ficha: el trabajador nuevo (`newWorker`) o los
// campos elegidos del que existe (`patch`), el contrato si no se cruza con
// otro período de la persona y las correcciones de la oficina, que guarda la
// ficha de ingreso. `leader` es el líder elegido al revisarla: a uno que ya
// existe se le suma a su historial si es otro. `employmentSkip` dice por qué
// no va el contrato.
export function applyItem({ form, worker, takes, hiring, employments, withEmployment = true, corrections, leader = "" }) {
  const fixes = corrections && Object.keys(corrections).length ? corrections : null;
  const newWorker = worker ? null : newWorkerOf(form, fixes, leader);
  const target = worker || { id: newWorker.rut, rut: newWorker.rut, name: newWorker.name };
  const patch = worker ? workerPatch(form, takes ?? defaultTakes(applyRows(form, worker, fixes)), fixes) : null;
  const newLeader = normalizeLeader(leader);
  if (patch && newLeader && newLeader !== normalizeLeader(worker.groupLeader?.[0])) patch.groupLeader = [newLeader, ...(worker.groupLeader || [])];
  const draft = hiringEmploymentOf(hiring, { ...target, name: patch?.name || target.name });
  const reason = employmentError(employments || [], draft);
  const employment = withEmployment && !reason ? draft : null;
  return {
    formId: form.id,
    workerId: target.id,
    newWorker,
    patch,
    employment,
    employmentSkip: withEmployment ? reason : "",
    corrections: fixes,
  };
}

// Aplicar varias fichas de una contratación con lo que se toma por defecto.
// Una ficha cuyo RUT trae también otra de las elegidas queda afuera (la
// oficina la revisa sola), y los contratos se revisan contra los períodos de
// cada persona y los que se van creando.
export function planApply(forms, { hiring, workerOf, employments }) {
  const byRut = new Map();
  for (const f of forms) {
    const rut = normalizeRut(f.rut);
    byRut.set(rut, (byRut.get(rut) || 0) + 1);
  }
  const items = [];
  const skipped = [];
  const planned = [...(employments || [])];
  for (const form of forms) {
    if (form.status !== "pending") continue;
    if (byRut.get(normalizeRut(form.rut)) > 1) {
      skipped.push({ form, reason: "Otra ficha elegida trae el mismo RUT." });
      continue;
    }
    const item = applyItem({ form, worker: workerOf(form.rut), hiring, employments: planned });
    if (item.employment) planned.push(item.employment);
    items.push(item);
  }
  return { items, skipped };
}
