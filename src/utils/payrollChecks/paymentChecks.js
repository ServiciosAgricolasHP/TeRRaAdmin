// Revisiones de los datos de pago de la nómina. Cada una devuelve
// `[{ person, severity, lines }]`.
import { accountTypeLabel, bankName, isCashBank, rutWithoutDv } from "../banks";
import { validateAccountNumber } from "../payroll";
import { formatRutForDisplay, normalizeRut } from "../rutUtils";
import { SEVERITY, listText } from "./checkContext";

const digits = (v) => String(v || "").replace(/\D/g, "").replace(/^0+/, "");

// La cuenta de un item, con la tupla `bankDetails` de los items antiguos como
// respaldo.
function accountOf(item) {
  const bd = item?.bankDetails || [];
  const bankCode = String(item?.bankCode ?? bd[3] ?? "").toUpperCase();
  const type = item?.accountType ?? bd[2];
  return {
    cash: isCashBank(bankCode),
    bankCode,
    number: digits(item?.accountNumber ?? bd[1]),
    rawNumber: String(item?.accountNumber ?? bd[1] ?? "").trim(),
    type: type == null || type === "" ? null : Number(type),
    paymentRut: normalizeRut(item?.paymentRut ?? bd[0] ?? ""),
  };
}

const known = (a) => a.cash || !!(a.bankCode || a.number);

const sameAccount = (a, b) =>
  a.cash === b.cash && (a.cash || (a.bankCode === b.bankCode && a.number === b.number && a.type === b.type && a.paymentRut === b.paymentRut));

// "BancoEstado · Cuenta RUT · 11111111".
const bankText = (a) => [bankName(a.bankCode), a.type != null ? accountTypeLabel(a.type) : "", a.number || "sin número"].filter(Boolean).join(" · ");

function accountText(a) {
  if (a.cash) return "efectivo";
  const text = bankText(a);
  return a.paymentRut ? `${text} (RUT ${formatRutForDisplay(a.paymentRut)})` : text;
}

// La cuenta cambió desde la última nómina que le pagó a la persona. Rojo si
// ahora va a una cuenta; naranja si pasó a efectivo.
export function accountChanged(ctx) {
  const found = [];
  for (const r of ctx.rows) {
    const last = ctx.historyOf(r.person)[0];
    if (!last) continue;
    const before = accountOf(last.item);
    const now = accountOf(r.item);
    if (!known(before) || sameAccount(before, now)) continue;
    found.push({
      person: r.person,
      severity: now.cash ? SEVERITY.orange : SEVERITY.red,
      lines: [`Antes (${last.payroll.name || "nómina anterior"}): ${accountText(before)}`, `Ahora: ${accountText(now)}`],
    });
  }
  return found;
}

// Una Cuenta RUT cuyo número no es el RUT de pago sin el dígito verificador.
export function cuentaRutMismatch(ctx) {
  const found = [];
  for (const r of ctx.rows) {
    const a = accountOf(r.item);
    if (a.cash || a.type !== 3 || !a.number) continue;
    const payRut = a.paymentRut || normalizeRut(r.item.rut);
    if (a.number === digits(rutWithoutDv(payRut))) continue;
    found.push({
      person: r.person,
      severity: SEVERITY.red,
      lines: [`La Cuenta RUT ${a.number} no es el RUT de pago ${formatRutForDisplay(payRut)}`],
    });
  }
  return found;
}

// La nómina le paga por banco y la cuenta falta o no es válida: el archivo del
// banco no se puede armar bien. El número se valida crudo, con sus ceros
// iniciales, que son parte de la cuenta. En efectivo no hay cuenta, y a quien
// no tiene ficha lo marca "Sin ficha".
export function missingAccount(ctx) {
  const found = [];
  for (const r of ctx.rows) {
    if (!r.worker) continue;
    const a = accountOf(r.item);
    if (a.cash) continue;
    if (!a.bankCode) {
      found.push({ person: r.person, severity: SEVERITY.red, lines: ["Sin banco: no dice en cuál depositar"] });
      continue;
    }
    if (!a.rawNumber) {
      found.push({ person: r.person, severity: SEVERITY.red, lines: ["Sin número de cuenta"] });
      continue;
    }
    const issue = validateAccountNumber(a.rawNumber, a.bankCode);
    if (issue) found.push({ person: r.person, severity: SEVERITY.red, lines: [`La cuenta ${a.rawNumber} no es válida: ${issue}`] });
  }
  return found;
}

// Los RUT propios de una persona: el del item, el de su ficha y los anteriores.
function ownRuts(r) {
  const w = r.worker;
  return [r.item.rut, r.person, w?.id, w?.rut, ...(w?.rutHistory || [])].filter(Boolean).map(normalizeRut);
}

// Es el titular de la cuenta en la que cobra: el RUT de pago es el suyo o no hay.
const holdsAccount = (r) => {
  const pay = accountOf(r.item).paymentRut;
  return !pay || ownRuts(r).includes(pay);
};

const personText = (r) => r.name || formatRutForDisplay(r.item.rut);

// Dos o más personas cobran en la misma cuenta. Se marca a quienes cobran en
// la cuenta de otro, no al titular: "Cobra en la cuenta de ANA PÉREZ". El
// titular es el de la nómina o, si no está, el titular de la ficha o el RUT de
// pago. Cada alerta trae su cuenta (`account`: `{ key, holder, holderName,
// holderRut, holderInPayroll, label }`), para mostrarlas juntas por cuenta.
export function sharedAccount(ctx) {
  const groups = new Map();
  for (const r of ctx.rows) {
    const a = accountOf(r.item);
    if (a.cash || !a.number) continue;
    const k = `${a.bankCode}|${a.number}`;
    if (!groups.has(k)) groups.set(k, []);
    if (!groups.get(k).some((x) => x.person === r.person)) groups.get(k).push(r);
  }
  const found = [];
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    const holders = list.filter(holdsAccount);
    const users = list.filter((r) => !holders.includes(r));
    if (!users.length) continue;
    const a = accountOf(users[0].item);
    const named = users.map((x) => String(x.item.paymentName || "").trim()).find(Boolean);
    const holderName = holders.length ? listText(holders.map(personText)) : named || "";
    const holderRut = holders.length ? normalizeRut(holders[0].item.rut) : a.paymentRut;
    const holder = holderName || `RUT ${formatRutForDisplay(holderRut)}`;
    const account = { key, holder, holderName, holderRut, holderInPayroll: holders.length > 0, label: bankText(a) };
    for (const r of users) {
      found.push({ person: r.person, severity: SEVERITY.orange, lines: [`Cobra en la cuenta de ${holder}`], account });
    }
  }
  return found;
}

// Las alertas de "Cuenta compartida" juntas por cuenta, por el nombre del
// titular: `[{ account, alerts }]`.
export function sharedAccountGroups(alerts) {
  const byKey = new Map();
  for (const a of alerts || []) {
    if (!a.account) continue;
    if (!byKey.has(a.account.key)) byKey.set(a.account.key, { account: a.account, alerts: [] });
    byKey.get(a.account.key).alerts.push(a);
  }
  return [...byKey.values()].sort((x, y) => x.account.holder.localeCompare(y.account.holder, "es", { sensitivity: "base" }));
}

// Cobra en la cuenta de otra persona y la ficha no dice de quién es. En
// efectivo no hay cuenta.
export function missingPayee(ctx) {
  const found = [];
  for (const r of ctx.rows) {
    if (accountOf(r.item).cash) continue;
    const pay = normalizeRut(r.item.paymentRut);
    if (!pay || String(r.item.paymentName || "").trim()) continue;
    if (ownRuts(r).includes(pay)) continue;
    found.push({ person: r.person, severity: SEVERITY.orange, lines: [`Cobra en la cuenta del RUT ${formatRutForDisplay(pay)}, sin titular en la ficha`] });
  }
  return found;
}

// Primera vez en una nómina.
export function firstPayment(ctx) {
  return ctx.rows
    .filter((r) => !ctx.historyOf(r.person).length)
    .map((r) => ({ person: r.person, severity: SEVERITY.info, lines: ["Primera vez en una nómina"] }));
}
