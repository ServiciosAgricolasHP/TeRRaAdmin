import { useState } from "react";
import { useToast } from "../contexts/ToastContext";
import { addAttachments, removeAttachment } from "../services/attachments";
import { attachmentKind } from "../utils/attachments";
import { attempt } from "../utils/attempt";
import { errorText } from "../utils/errorText";
import { prepareAttachments, readClipboardImages } from "../utils/prepareAttachments";

// Subir y quitar los adjuntos de `owner` (un vencimiento, una nómina, un
// resumen), con el `target` de su colección (`services/attachments.js`); `extra`
// va en la ficha de cada archivo nuevo. Los archivos se suben apenas se eligen,
// se pegan o se arrastran: no hay nada que guardar después.
// Con `scan` (✨ Limpiar las fotos, encendido de partida con `scanByDefault`),
// cada foto pasa antes por el escáner (`ScanModal`), una a la vez, y la tanda
// se sube cuando se terminan de revisar todas.
export function useAttachments({ target, owner, extra, onSaved, scanByDefault = false }) {
  const toast = useToast();
  // null | { label, done, total, undo }; sin total, el avance queda indeterminado.
  const [stage, setStage] = useState(null);
  const [rejected, setRejected] = useState([]);
  const [scan, setScan] = useState(scanByDefault);
  // null | { photos, at, others, scanned, kept }: `at` es la foto que está en
  // el escáner; las hojas limpias van en `scanned` y las fotos tal cual en
  // `kept`.
  const [scanning, setScanning] = useState(null);

  const busy = !!stage || !!scanning;

  // `files` se preparan (achicar, revisar); `prepared` ya vienen listos.
  const upload = async (files, prepared) => {
    setRejected([]);
    setStage({ label: "Preparando", done: 0, total: 0 });
    const { ready: fromFiles, rejected: why } = await prepareAttachments(files);
    const ready = [...prepared, ...fromFiles];
    setRejected(why);
    if (ready.length > 0) {
      setStage({ label: "Subiendo", done: 0, total: ready.length });
      const onProgress = (done) => setStage({ label: "Subiendo", done, total: ready.length });
      const { error: err } = await attempt(() => addAttachments(target, owner, ready, { onProgress, extra }));
      if (err) toast.error(errorText(err));
      else await onSaved(ready.length === 1 ? "Adjunto guardado" : `${ready.length} adjuntos guardados`);
    }
    setStage(null);
  };

  const add = async (files) => {
    if (busy || files.length === 0) return;
    const photos = scan ? files.filter((f) => attachmentKind(f) === "image") : [];
    if (photos.length === 0) {
      await upload(files, []);
      return;
    }
    setRejected([]);
    setScanning({ photos, at: 0, others: files.filter((f) => !photos.includes(f)), scanned: [], kept: [] });
  };

  // Lo que se decidió con la foto que está en el escáner: `{ scanned }` (la
  // hoja limpia), `{ kept }` (la foto tal cual) o nada (no se sube). Con la
  // última, sube la tanda.
  const scanAnswered = async ({ scanned, kept } = {}) => {
    if (!scanning) return;
    const next = {
      ...scanning,
      at: scanning.at + 1,
      scanned: scanned ? [...scanning.scanned, scanned] : scanning.scanned,
      kept: kept ? [...scanning.kept, kept] : scanning.kept,
    };
    if (next.at < next.photos.length) {
      setScanning(next);
      return;
    }
    setScanning(null);
    const files = [...next.kept, ...next.others];
    if (files.length + next.scanned.length > 0) await upload(files, next.scanned);
  };

  const pasteFromClipboard = async () => {
    const { value: files, error: err } = await attempt(() => readClipboardImages());
    if (err) toast.error(errorText(err));
    else if (files.length === 0) toast.error("No hay una imagen copiada. Copia la imagen primero y vuelve a intentar.");
    else await add(files);
  };

  const remove = async (attachment) => {
    setStage({ label: "Quitando", done: 0, total: 0, undo: true });
    const { error: err } = await attempt(() => removeAttachment(target, owner, attachment));
    if (err) toast.error(errorText(err));
    else await onSaved("Adjunto quitado");
    setStage(null);
  };

  return {
    busy,
    stage,
    rejected,
    clearRejected: () => setRejected([]),
    add,
    pasteFromClipboard,
    remove,
    scan,
    setScan,
    // La foto que está en el escáner y su lugar en la tanda.
    scanPhoto: scanning ? scanning.photos[scanning.at] : null,
    scanPosition: scanning ? scanning.at + 1 : 0,
    scanTotal: scanning ? scanning.photos.length : 0,
    scanAnswered,
  };
}
