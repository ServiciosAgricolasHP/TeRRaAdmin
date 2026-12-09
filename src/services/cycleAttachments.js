// Los adjuntos de las anotaciones del día de un ciclo: la ficha de cada uno va
// en `attachments` del ciclo, con la labor (`laborId`) y el día (`date`) que
// respalda, y el archivo en Cloud Storage, en `cycles/{ciclo}/{adjunto}-{nombre}`
// (`services/attachments.js`). Los archivos se borran antes que lo que los
// nombra: si Storage falla, el ciclo queda como estaba.
import { cyclesService } from "./index";
import { deleteAttachmentFiles } from "./attachments";
import { deleteFile } from "./storageFiles";

export const CYCLE_ATTACHMENTS_FOLDER = "cycles";

// Borra los archivos de un ciclo que se va a eliminar. El ciclo se lee de
// nuevo: la copia de la lista puede no traer lo que se subió recién en otro
// equipo.
export async function deleteCycleFiles(cycleId) {
  await deleteAttachmentFiles(await cyclesService.getById(cycleId));
}

// Borra los archivos de la labor que se quita y devuelve los adjuntos que
// quedan en el ciclo.
export async function deleteLaborFiles(attachments, laborId) {
  const list = attachments || [];
  await Promise.all(list.filter((a) => a.laborId === laborId).map((a) => deleteFile(a.path)));
  return list.filter((a) => a.laborId !== laborId);
}
