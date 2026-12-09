import { useToast } from "../../contexts/ToastContext";
import { useAttachments } from "../../hooks/useAttachments";
import { useValuesChanged } from "../../hooks/useValuesChanged";
import { CYCLE_ATTACHMENTS_FOLDER } from "../../services/cycleAttachments";

const NONE = [];

// Fotos y documentos de la anotación del día abierta (`editingDayNote`), como
// la planilla de asistencia: van en `cycle.attachments`, cada uno con su
// labor y su día (`services/cycleAttachments.js`). Se guardan con
// `cycleWrite`, así un ciclo cerrado no los cambia. Las fotos pasan por el
// escáner de partida (✨ Limpiar las fotos). Los avisos de lo que no se
// adjuntó se borran al cambiar de día.
export function useDayAttachments({ cycle, cycleWrite, editingDayNote, setCycle }) {
  const toast = useToast();
  const laborId = editingDayNote?.laborId ?? null;
  const date = editingDayNote?.date ?? null;
  const target = {
    folder: CYCLE_ATTACHMENTS_FOLDER,
    save: async (_id, attachments) => {
      await cycleWrite({ attachments });
      setCycle((c) => (c ? { ...c, attachments } : c));
    },
  };
  const uploads = useAttachments({
    target,
    owner: cycle,
    extra: { laborId, date },
    onSaved: (message) => toast.success(message),
    scanByDefault: true,
  });
  if (useValuesChanged([laborId, date]) && uploads.rejected.length > 0) uploads.clearRejected();
  const files = (cycle?.attachments || NONE).filter((a) => a.laborId === laborId && a.date === date);
  return { files, uploads };
}
