import { createService } from "./firestoreBase";
import { createSyncedList } from "./syncedList";

// La ficha esencial de cada trabajador (`harvestWorkers`): nombre, RUT, QR,
// líder y datos de pago. La escribe solo la función `syncHarvestWorker`
// (functions/harvestWorkers.js), y la lee una cuenta de cosecha, que no lee
// `worker`.
const harvestWorkersService = createService("harvestWorker", "harvestWorkers");

// Una lista sincronizada (`createSyncedList`): la primera vez se lee entera y
// después cada puesta al día trae lo que la función escribió desde la marca.
// La función borra la ficha de un trabajador borrado o unido a otro, y el
// conteo la saca de la copia.
const harvestWorkersList = createSyncedList(harvestWorkersService, {
  order: ["name", "asc"],
  syncKey: "harvestWorkers.sync",
  fullEveryDays: 30,
  checkCount: true,
});

export const listHarvestWorkers = (opts) => harvestWorkersList.list(opts);
