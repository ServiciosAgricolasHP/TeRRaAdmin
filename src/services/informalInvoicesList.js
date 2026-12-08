import { informalInvoicesService } from "./index";
import { createSyncedList } from "./syncedList";

// Las facturas informales de todas las empresas, de la más nueva a la más
// vieja: una lista sincronizada (`createSyncedList`) que comparten Facturación
// y el resumen del ciclo. Se lee entera una vez por semana en cada navegador,
// o cuando el conteo no calza con la copia (se eliminó una en otro equipo), y
// entre medio se pone al día con lo que cambió. Las escrituras de este equipo
// la corrigen en su lugar (`additive`, services/index.js).
const informalInvoicesList = createSyncedList(informalInvoicesService, {
  order: ["date", "desc"],
  syncKey: "informalInvoices.sync",
  fullEveryDays: 7,
  checkCount: true,
});

export const listInformalInvoices = (opts) => informalInvoicesList.list(opts);
