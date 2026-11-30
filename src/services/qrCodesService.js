// Asignación de códigos QR a los trabajadores. El padrón de cada prefijo, que
// lee la app de escaneo, lo pone al día la función `syncHarvestWorker` con cada
// escritura de una ficha (functions/harvestWorkers.js).
import { workersService } from "./workersService";
import { enqueueFunctionJob, waitForFunctionJob } from "./functionJobsService";
import { codesOfWorker, codesToRelease } from "../utils/qrCodes";

// Rehacer los padrones lee todas las fichas.
const REBUILD_TIMEOUT_MS = 5 * 60_000;

// Deja `code` en manos de `toWorker`: se lo quita a quien lo tuviera y suelta
// el que esa persona ya tenía de la misma cosecha. Devuelve los códigos que
// quedaron libres, para informarlos.
export async function assignQrCode(code, toWorker, fromWorker) {
  const clean = String(code || "").trim().toUpperCase();
  if (!clean) throw new Error("El código es obligatorio");
  if (fromWorker && fromWorker.id === toWorker.id) return { released: [], code: clean };

  if (fromWorker) {
    await workersService.update(fromWorker.id, {
      idQr: codesOfWorker(fromWorker).filter((c) => c !== clean),
    });
  }
  const already = codesOfWorker(toWorker);
  const released = codesToRelease(already, clean);
  if (!already.includes(clean) || released.length) {
    await workersService.update(toWorker.id, {
      idQr: [...already.filter((c) => !released.includes(c)), ...(already.includes(clean) ? [] : [clean])],
    });
  }

  return { released, code: clean };
}

// Pide al servidor rehacer los padrones y las fichas esenciales desde `worker`
// (job `rebuildHarvestWorkers`, solo un admin). Resuelve con el resultado del
// job: lo que difería en cada uno.
export async function requestRosterRebuild(user) {
  const ref = await enqueueFunctionJob("rebuildHarvestWorkers", null, user);
  return waitForFunctionJob(ref, { timeoutMs: REBUILD_TIMEOUT_MS });
}
