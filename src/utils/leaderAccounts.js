// La cuenta del líder de grupo y las cuentas compartidas. Muchos trabajadores
// cobran en la cuenta de su líder, que también es un trabajador: su ficha
// dice qué grupo lidera (`leadsGroup`), y de ella sale la cuenta que se les
// copia a los demás. Al cambiar una cuenta propia, las otras fichas que cobran
// en ella se pueden cambiar con ella.
import { ACCOUNT_TYPE_RUT, cleanAccountNumber, isCashBank, lacksAccount, paysToOtherPerson, rutWithoutDv } from "./banks";
import { normalizeLeader } from "./payroll";
import { normalizeRut } from "./rutUtils";
import { toProperName } from "./nameUtils";
import { activeWorkers } from "./workerMerge";

const NONE = [];

// Una cuenta, para compararla: el RUT de pago, el banco y el número limpio.
// El tipo no cuenta: una Cuenta RUT es una cuenta vista del Banco Estado con
// el RUT como número. En efectivo o sin número, null.
export function accountKeyOf(bankDetails) {
  const bd = bankDetails || NONE;
  if (!bd[3] || isCashBank(bd[3])) return null;
  const number = cleanAccountNumber(bd[1]);
  if (!number) return null;
  return `${normalizeRut(bd[0])}|${bd[3]}|${number}`;
}

// La ficha que lidera el grupo `group` (`leadsGroup`), sin contar la de
// `exceptId` ni las unidas a otra. null si ninguna lo lidera.
export function leaderWorkerOf(workers, group, exceptId = "") {
  const name = normalizeLeader(group);
  if (!name) return null;
  return activeWorkers(workers).find((w) => w.id !== exceptId && normalizeLeader(w.leadsGroup) === name) || null;
}

// La cuenta del líder para copiarla: su nombre, la cuenta y el titular (el
// líder si la cuenta es suya, o el titular que dice su ficha). null si cobra
// en efectivo o le falta la cuenta.
export function leaderAccountOf(leader) {
  const bd = leader?.bankDetails;
  if (!bd || isCashBank(bd[3]) || lacksAccount(bd)) return null;
  const rut = leader.rut || leader.id;
  const payRut = normalizeRut(bd[0] || rut);
  const holder = paysToOtherPerson(rut, payRut) ? leader.paymentName : leader.name;
  return {
    name: toProperName(leader.name),
    group: normalizeLeader(leader.leadsGroup),
    bankDetails: [payRut, cleanAccountNumber(bd[1]), Number(bd[2]), bd[3]],
    holder: toProperName(holder),
  };
}

// Los campos de la forma de pago (`PaymentSection`) de quien cobra en la
// cuenta del líder: el titular va solo si la cuenta es de otra persona.
export function leaderPaymentFields(account, rut) {
  const [payRut, number, type, bankCode] = account.bankDetails;
  return {
    bd_paymentRut: payRut,
    paymentName: paysToOtherPerson(rut, payRut) ? account.holder : "",
    bd_accountNumber: number,
    bd_accountType: type,
    bd_bankCode: bankCode,
  };
}

// Si los campos de la forma de pago ya son la cuenta del líder.
export function isLeaderAccount(form, account) {
  if (!form || !account) return false;
  const number = Number(form.bd_accountType) === ACCOUNT_TYPE_RUT ? rutWithoutDv(form.bd_paymentRut) : form.bd_accountNumber;
  return accountKeyOf([form.bd_paymentRut, number, form.bd_accountType, form.bd_bankCode]) === accountKeyOf(account.bankDetails);
}

// Si al guardar `after` cambia la cuenta propia de la ficha: la anterior era
// suya (el RUT de pago es el de la ficha) y la nueva es otra, o efectivo.
export function ownAccountChanged(worker, before, after) {
  const key = accountKeyOf(before);
  if (!key) return false;
  const own = [worker?.id, worker?.rut, ...(worker?.rutHistory || NONE)].filter(Boolean).map(normalizeRut);
  if (!own.includes(normalizeRut(before[0]))) return false;
  return accountKeyOf(after) !== key;
}

// Las otras fichas que cobran en la cuenta `bankDetails`, sin las unidas a
// otra, por nombre.
export function accountSharersOf(workers, worker, bankDetails) {
  const key = accountKeyOf(bankDetails);
  if (!key) return [];
  return activeWorkers(workers)
    .filter((w) => w.id !== worker?.id && accountKeyOf(w.bankDetails) === key)
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "es"));
}

// La forma de pago de quien cobra en la cuenta de `owner` cuando esa cuenta
// cambia a `bankDetails`: la misma cuenta, con el titular de la nueva (el
// dueño si es suya, o `paymentName`). Sin titular si la cuenta es de quien
// cobra.
export function sharerPayment(sharer, { owner, bankDetails, paymentName }) {
  const payRut = normalizeRut(bankDetails[0]);
  const ownerRut = owner.rut || owner.id;
  const holder = paysToOtherPerson(ownerRut, payRut) ? toProperName(paymentName) : toProperName(owner.name);
  return {
    bankDetails: [payRut, bankDetails[1], bankDetails[2], bankDetails[3]],
    paymentName: paysToOtherPerson(sharer.rut || sharer.id, payRut) ? holder : "",
  };
}
