// Qué resúmenes de transporte trae la pestaña Resúmenes.

import { millisOf } from "./syncedList";

// Sin "ver pagados antiguos": todos los resúmenes sin pagar, con la antigüedad
// que tengan, y los pagados desde `sinceMs`. Un pagado cuenta por el momento en
// que se pagó (`paidAt`) o, sin esa marca, por el de su creación; sin ninguna
// de las dos queda fuera.
export function recentPayments(payments, sinceMs) {
  return (payments || []).filter((p) => {
    if (p.status !== "paid") return true;
    const ms = millisOf(p.paidAt) || millisOf(p.createdAt);
    return ms > 0 && ms >= sinceMs;
  });
}
