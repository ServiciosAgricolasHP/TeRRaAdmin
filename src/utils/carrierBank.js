import { ACCOUNT_TYPE_RUT, accountTypeLabel, bankName, cleanAccountNumber, DEFAULT_BANK_CODE, rutWithoutDv } from "./banks";
import { formatRutForDisplay, normalizeRut, validateRut } from "./rutUtils";

// Los datos bancarios de un transportista (`carriers.bank`): a quién se le
// transfiere. `{ holderRut, holderName, bankCode, accountType, accountNumber,
// email }`, o null si no tiene.

const FIELDS = ["holderRut", "holderName", "bankCode", "accountType", "accountNumber", "email"];

// El formulario: cada campo como texto, vacío si falta.
export function carrierBankForm(bank) {
  const out = {};
  for (const f of FIELDS) out[f] = bank?.[f] == null ? "" : String(bank[f]);
  return out;
}

const isEmpty = (form) => FIELDS.every((f) => !String(form?.[f] ?? "").trim());

// Si se le puede transferir: para eso hacen falta el RUT del titular, el banco
// y el número de cuenta. Es lo que mira la nómina de transporte para saber si
// una fila puede ir al archivo del banco.
export const hasBankAccount = (bank) => !!(bank?.accountNumber && bank?.bankCode && bank?.holderRut);

const isCuentaRut = (form) => String(form?.accountType) === String(ACCOUNT_TYPE_RUT);

// La Cuenta RUT del Banco Estado: el número es el RUT sin el dígito.
export function withCuentaRut(form) {
  const rut = normalizeRut(form?.holderRut);
  return {
    ...form,
    bankCode: DEFAULT_BANK_CODE,
    accountType: String(ACCOUNT_TYPE_RUT),
    accountNumber: rut ? rutWithoutDv(rut) : form?.accountNumber || "",
  };
}

// Qué falta o está mal, o null. Sin ningún dato también vale: el
// transportista queda sin datos bancarios.
export function carrierBankError(form) {
  if (isEmpty(form)) return null;
  if (!validateRut(form.holderRut)) return "Revisa el RUT del titular de la cuenta.";
  if (!String(form.bankCode || "").trim()) return "Elige el banco.";
  if (String(form.accountType ?? "").trim() === "") return "Elige el tipo de cuenta.";
  if (!cleanAccountNumber(form.accountNumber) && !isCuentaRut(form)) return "Escribe el número de cuenta.";
  const email = String(form.email || "").trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Revisa el correo.";
  return null;
}

// Lo que se guarda, o null si no hay datos. El RUT va sin puntos, el número
// solo con sus dígitos (`cleanAccountNumber`) y, en una Cuenta RUT sin número,
// el RUT sin el dígito. El titular va tal como se escribió: se copia al banco.
export function cleanCarrierBank(form) {
  if (!form || isEmpty(form)) return null;
  const holderRut = normalizeRut(form.holderRut);
  const typed = cleanAccountNumber(form.accountNumber);
  return {
    holderRut,
    holderName: String(form.holderName || "").trim(),
    bankCode: String(form.bankCode || "").trim(),
    accountType: Number(form.accountType),
    accountNumber: typed || (isCuentaRut(form) && holderRut ? rutWithoutDv(holderRut) : ""),
    email: String(form.email || "").trim().toLowerCase(),
  };
}

// Una línea para la tarjeta: "Banco del Estado de Chile · Cuenta RUT · 12345678".
// El número va limpio, como en el texto para transferir.
export function carrierBankLine(bank) {
  if (!bank) return "";
  return [bankName(bank.bankCode), accountTypeLabel(bank.accountType), cleanAccountNumber(bank.accountNumber)].filter(Boolean).join(" · ");
}

// El texto que se copia para transferir, una línea por dato, con el número
// solo con sus dígitos. Sin titular, va el nombre del transportista.
export function carrierBankText(bank, fallbackName = "") {
  if (!bank) return "";
  return [
    bank.holderName || fallbackName,
    bank.holderRut ? `RUT ${formatRutForDisplay(bank.holderRut)}` : "",
    bankName(bank.bankCode),
    `${accountTypeLabel(bank.accountType)} N° ${cleanAccountNumber(bank.accountNumber)}`,
    bank.email,
  ]
    .filter(Boolean)
    .join("\n");
}
