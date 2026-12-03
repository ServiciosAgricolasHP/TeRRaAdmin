import { qrPrefixesService } from "./index";
import { createSyncedList } from "./syncedList";

// Los prefijos QR (`qrPrefixes`), por etiqueta: una lista sincronizada
// (`createSyncedList`) que comparten Pesajes QR, el candado de la grilla del
// ciclo y la revisión de la nómina. Se lee entera una vez por semana en cada
// navegador, o cuando el conteo no calza con la copia (se eliminó uno en otro
// equipo), y entre medio cada puesta al día trae los que cambiaron: un prefijo
// reapuntado o sincronizado en otro equipo llega con la siguiente. Las
// escrituras de este equipo la corrigen en su lugar (`additive`,
// services/index.js). La copia trae también el padrón, que TeRRa no usa: lo
// que el escáner escribe en él sin `updatedAt` llega con la carga completa.
const qrPrefixesList = createSyncedList(qrPrefixesService, {
  order: ["label", "asc"],
  syncKey: "qrPrefixes.sync",
  fullEveryDays: 7,
  checkCount: true,
});

// La lista y cuántas lecturas costó (0 si salió de la copia). `fresh` pone al
// día sin esperar el minuto.
export const syncQrPrefixes = (opts) => qrPrefixesList.sync(opts);
export const listQrPrefixes = (opts) => qrPrefixesList.list(opts);
