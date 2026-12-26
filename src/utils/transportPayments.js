// Cuánto de un resumen de transporte está cobrado y cuánto falta.

// Un resumen `paid` está cerrado entero. Si sigue pendiente, los abonos cuentan
// como cobrado (topados al total con `Math.min`) y el resto es deuda.
//
// Vive suelto porque lo usan la tabla del balance, el modal por transportista y
// el reparto de un pago (`carrierPayment.js`): si cada uno lo calculara a su
// manera, el modal contradiría a la fila que lo abrió.
export function paymentSplit(p) {
  const total = Number(p?.total) || 0;
  if (p?.status === "paid") return { pending: 0, paid: total, total };
  const abonado = (p?.abonos || []).reduce((s, a) => s + (Number(a.amount) || 0), 0);
  return { pending: Math.max(0, total - abonado), paid: Math.min(abonado, total), total };
}
