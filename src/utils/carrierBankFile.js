// Las filas del archivo del banco de una nómina de transporte: una por fila de
// transferencia. Las de cheque no entran, igual que el efectivo de una nómina
// de trabajadores.
//
// Los datos bancarios de un transportista son datos de transferencia, no su
// razón social: el RUT del archivo es el del titular de la cuenta y el nombre,
// el que calza con ese RUT. Por eso el RUT de la persona y el de pago son el
// mismo y el formato no la trata como "cuenta de otra persona".

const NONE = [];

export function carrierBankItems(payroll) {
  return (payroll?.items || NONE)
    .filter((it) => it.method === "bank")
    .map((it) => ({
      rut: it.bank?.holderRut || "",
      paymentRut: it.bank?.holderRut || "",
      name: it.bank?.holderName || it.carrierName || "",
      paymentName: it.bank?.holderName || "",
      accountNumber: it.bank?.accountNumber || "",
      bankCode: it.bank?.bankCode || "",
      accountType: Number(it.bank?.accountType) || 0,
      email: it.bank?.email || "",
      amount: Math.round(Number(it.amount) || 0),
    }));
}
