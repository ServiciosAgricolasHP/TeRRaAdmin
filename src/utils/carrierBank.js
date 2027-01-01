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

// La cuenta lista para mostrarla: el titular (sin uno, el nombre del
// transportista), su RUT con puntos, el banco y el tipo de cuenta con sus
// nombres, y el número solo con sus dígitos. Es lo que ven la tarjeta, el
// resumen del transportista y el texto que se copia, así que los tres dicen lo
// mismo. `null` si no tiene datos.
export function carrierBankView(bank, fallbackName = "") {
  if (!bank) return null;
  return {
    holder: bank.holderName || fallbackName || "",
    rut: bank.holderRut ? formatRutForDisplay(bank.holderRut) : "",
    bankName: bankName(bank.bankCode),
    accountType: accountTypeLabel(bank.accountType),
    accountNumber: cleanAccountNumber(bank.accountNumber),
    email: bank.email || "",
  };
}

// El texto que se copia para transferir, una línea por dato.
export function carrierBankText(bank, fallbackName = "") {
  const v = carrierBankView(bank, fallbackName);
  if (!v) return "";
  return [
    v.holder,
    v.rut ? `RUT ${v.rut}` : "",
    v.bankName,
    `${v.accountType} N° ${v.accountNumber}`,
    v.email,
  ]
    .filter(Boolean)
    .join("\n");
}
