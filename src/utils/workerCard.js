import { normalizeRut } from "./rutUtils";
import { accountTypeLabel, bankName, isCashBank, paysToOtherPerson } from "./banks";

// Lo que lleva la ficha para compartir de un trabajador: su nombre y su RUT,
// la cuenta donde cobra si cobra por transferencia, y sus códigos QR. Sale de
// lo guardado en la ficha (`bankDetails`: RUT de pago, número, tipo y banco),
// sin datos personales ni contratos. El titular va solo si la cuenta es de
// otra persona. Los RUT van sin puntos.
export function workerCardOf(worker) {
  const rut = normalizeRut(worker?.rut || worker?.id || "");
  const [paymentRut, number, type, bankCode] = worker?.bankDetails || [];
  const accountNumber = String(number ?? "").trim();
  const hasAccount = !!bankCode && !isCashBank(bankCode) && !!accountNumber;
  const holderRut = normalizeRut(paymentRut || rut);
  const otherHolder = hasAccount && paysToOtherPerson(rut, holderRut);
  return {
    name: worker?.name || "",
    rut,
    account: hasAccount
      ? {
          bank: bankName(bankCode),
          type: accountTypeLabel(type),
          number: accountNumber,
          ...(otherHolder ? { holderName: worker?.paymentName || "", holderRut } : {}),
        }
      : null,
    qrCodes: (worker?.idQr || []).map((c) => String(c ?? "").trim()).filter(Boolean),
  };
}

// La ficha como texto para pegar en un mensaje, con los RUT sin puntos.
export function workerCardText(card) {
  const lines = [card.name, `RUT ${card.rut}`];
  if (card.account) {
    lines.push("", `Banco: ${card.account.bank}`, `Tipo de cuenta: ${card.account.type}`, `N° de cuenta: ${card.account.number}`);
    if (card.account.holderRut) {
      lines.push(`Titular: ${card.account.holderName}`, `RUT del titular: ${card.account.holderRut}`);
    }
  }
  if (card.qrCodes.length) lines.push("", `QR: ${card.qrCodes.join(", ")}`);
  return lines.join("\n");
}
