import { toProperName } from "./nameUtils";
import { normalizeRut, validateRut } from "./rutUtils";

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
  { code: "730", name: "Tenpo" },
  { code: "875", name: "Mercado Pago" },
  { code: "672", name: "Coopeuch" },
  { code: "732", name: "Caja Los Andes (Tapp)" },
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

// Los datos de pago de quien cobra en efectivo: el pago queda a nombre del
// propio trabajador, sin titular, y el número de cuenta es un relleno (el que
// ya tenga la ficha o su RUT sin dígito verificador), porque en efectivo no hay
// cuenta.
export function cashBankDetails(worker) {
  const rut = normalizeRut(worker?.rut || worker?.id);
  const bd = worker?.bankDetails || [];
  const number = String(bd[1] ?? "").trim() || rutWithoutDv(rut);
  return [rut, number, bd[2] != null ? Number(bd[2]) : ACCOUNT_TYPE_RUT, CASH_BANK_CODE];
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

// Los campos de la forma de pago de la ficha del trabajador (`PaymentSection`)
// a partir de lo guardado. Sin cuenta, parte de la Cuenta RUT del trabajador.
export function paymentFieldsOf(bankDetails, paymentName, rut) {
  const bd = bankDetails || [];
  return {
    bd_paymentRut: bd[0] || rut,
    paymentName: paymentName || "",
    bd_accountNumber: bd[1] || rutWithoutDv(rut),
    bd_accountType: bd[2] != null ? Number(bd[2]) : ACCOUNT_TYPE_RUT,
    bd_bankCode: bd[3] || DEFAULT_BANK_CODE,
  };
}

// Lo que se guarda de esos campos: `{ bankDetails, paymentName }`, o
// `{ error }` con lo que falta. En efectivo no hay cuenta: el pago queda a
// nombre del trabajador, sin titular, y el número de cuenta es un relleno. Una
// Cuenta RUT es del Banco Estado, con el RUT de pago sin dígito verificador
// como número.
export function paymentOfForm(form, rut) {
  const accType = Number(form.bd_accountType);
  const isCash = isCashBank(form.bd_bankCode);
  const payRut = isCash ? rut : normalizeRut(form.bd_paymentRut || rut);
  if (!validateRut(payRut)) return { error: "RUT de pago inválido" };
  const paymentName = isCash ? "" : toProperName(form.paymentName);
  if (paysToOtherPerson(rut, payRut) && !paymentName) {
    return { error: "El RUT de pago es de otra persona: ingresa el nombre del titular" };
  }
  let bankCode;
  let accNumber;
  if (isCash) {
    bankCode = CASH_BANK_CODE;
    accNumber = String(form.bd_accountNumber || "").trim() || rutWithoutDv(payRut);
  } else {
    accNumber = accType === ACCOUNT_TYPE_RUT ? rutWithoutDv(payRut) : cleanAccountNumber(form.bd_accountNumber);
    if (!accNumber) return { error: "Número de cuenta requerido" };
    bankCode = accType === ACCOUNT_TYPE_RUT ? DEFAULT_BANK_CODE : form.bd_bankCode;
    if (!bankCode) return { error: "Selecciona el banco" };
  }
  return { bankDetails: [payRut, accNumber, accType, bankCode], paymentName };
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

// Una ficha nueva de la que solo se sabe el RUT y el nombre, según su RUT: bajo
// 23 millones es de un chileno (líder CHILENOS, con su Cuenta RUT); sobre 30
// millones, de un extranjero (líder EXTRANJEROS, sin llenar la nacionalidad)
// que cobra en efectivo. Entre medio queda sin líder ni forma de pago, para
// completarla a mano.
export const CHILEAN_RUT_BELOW = REVIEW_RUT_FROM;
export const FOREIGN_RUT_ABOVE = REVIEW_RUT_TO;

export function newWorkerDefaults(rut) {
  const normalized = normalizeRut(rut);
  const n = Number(rutWithoutDv(normalized));
  if (!n) return {};
  if (n < CHILEAN_RUT_BELOW) {
    return { groupLeader: "CHILENOS", bankDetails: defaultBankDetails(normalized) };
  }
  if (n > FOREIGN_RUT_ABOVE) return { groupLeader: "EXTRANJEROS", cash: true };
  return {};
}
