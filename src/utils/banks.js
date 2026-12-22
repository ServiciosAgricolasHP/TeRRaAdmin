import { normalizeRut } from "./rutUtils";

// Bancos chilenos — código para nóminas.
export const CASH_BANK_CODE = "EFE";
export const BANKS = [
  { code: "EFE", name: "Efectivo" },
  { code: "012", name: "Banco del Estado de Chile" },
  { code: "001", name: "Banco de Chile" },
  { code: "037", name: "Banco Santander" },
  { code: "016", name: "Banco de Crédito e Inversiones/Mach" },
  { code: "504", name: "Banco BBVA" },
  { code: "027", name: "Banco Corpbanca" },
  { code: "028", name: "Banco BICE" },
  { code: "055", name: "Banco Consorcio" },
  { code: "507", name: "Banco del Desarrollo" },
  { code: "051", name: "Banco Falabella" },
  { code: "009", name: "Banco Internacional" },
  { code: "039", name: "Banco Itaú Chile" },
  { code: "053", name: "Banco Ripley" },
  { code: "031", name: "HSBC Bank (Chile)" },
  { code: "014", name: "Scotiabank / Sud Americano" },
  { code: "730", name: "Tempo" },
  { code: "875", name: "Mercado Pago" },
];

export const ACCOUNT_TYPES = [
  { value: 0, label: "Cuenta Corriente", code: "CTD" },
  { value: 1, label: "Cuenta Vista", code: "JUV" },
  { value: 3, label: "Cuenta RUT", code: "JUV" },
];

export const bankName = (code) => BANKS.find((b) => b.code === code)?.name || code || "—";
export const accountTypeLabel = (v) => ACCOUNT_TYPES.find((t) => t.value === Number(v))?.label || "—";

// bankDetails = [paymentRut, accountNumber, accountType, bankCode]
export const DEFAULT_BANK_CODE = "012";
export const ACCOUNT_TYPE_RUT = 3;

export function rutWithoutDv(rut) {
  if (!rut) return "";
  const [num] = String(rut).split("-");
  return num || "";
}

export function defaultBankDetails(rut) {
  const num = rutWithoutDv(rut);
  return [rut, num, ACCOUNT_TYPE_RUT, DEFAULT_BANK_CODE];
}

// El RUT de pago es de otra persona: la cuenta no es del trabajador, y su
// ficha tiene que decir de quién es (`worker.paymentName`).
export function paysToOtherPerson(rut, paymentRut) {
  const pay = normalizeRut(paymentRut);
  return Boolean(pay) && pay !== normalizeRut(rut);
}

// Trabajador que cobra en la cuenta de otra persona sin el nombre de ella. En
// efectivo no hay cuenta, así que no falta.
export function lacksPaymentName(worker) {
  if (isCashBank(worker?.bankDetails?.[3])) return false;
  return paysToOtherPerson(worker?.rut || worker?.id, worker?.bankDetails?.[0]) && !String(worker?.paymentName || "").trim();
}

export function isCuentaRut(bankDetails) {
  return Number(bankDetails?.[2]) === ACCOUNT_TYPE_RUT;
}

export function isCashBank(bankCode) {
  return String(bankCode || "").toUpperCase() === CASH_BANK_CODE;
}

// El número de cuenta solo con sus dígitos y sin los ceros de la izquierda
// ("00-123-45678-09" → "1234567809"): la gente lo copia como se lo muestra su
// banco, con guiones, puntos o espacios, y para pagar basta el número.
export function cleanAccountNumber(value) {
  return String(value ?? "").replace(/\D/g, "").replace(/^0+/, "");
}

// El número de cuenta con que se paga: limpio (`cleanAccountNumber`). En
// efectivo no hay cuenta y el número es un relleno, que queda tal cual.
export function payableAccountNumber(number, bankCode) {
  return isCashBank(bankCode) ? String(number ?? "") : cleanAccountNumber(number);
}

// Una ficha que no cobra en efectivo y no tiene cuenta: le falta el banco o el
// número. En efectivo no hay cuenta, así que no falta.
export function lacksAccount(bankDetails) {
  if (isCashBank(bankDetails?.[3])) return false;
  return !bankDetails?.[3] || !cleanAccountNumber(bankDetails?.[1]);
}

// El número de un RUT, sin dígito verificador.
export function rutNumber(rut) {
  return Number(rutWithoutDv(normalizeRut(rut)));
}

// El tramo de RUT que no permite decidir si la persona es chilena o extranjera:
// queda sin líder ni forma de pago al importar y se revisa a mano.
export const REVIEW_RUT_FROM = 23_000_000;
export const REVIEW_RUT_TO = 30_000_000;

export function needsRutReview(rut) {
  const n = rutNumber(rut);
  return n >= REVIEW_RUT_FROM && n <= REVIEW_RUT_TO;
}
