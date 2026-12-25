import { AttachmentsModal } from "../../../components/AttachmentsModal";
import { useToast } from "../../../contexts/ToastContext";
import { payrollAttachments } from "../../../services/payrollsService";
import { ProgressOverlay } from "../ProgressOverlay";

// El avance de preparar, subir o quitar un adjunto, con el gato de Nómina: el
// que persigue su cola al quitar.
function progressInfo(stage) {
  const step = stage.undo ? "Quitando el adjunto..." : stage.total ? "Subiendo los adjuntos..." : "Preparando los archivos...";
  return {
    step,
    detail: stage.total ? `${stage.done} / ${stage.total}` : "",
    percent: stage.total ? (stage.done / stage.total) * 100 : 0,
    indeterminate: !stage.total,
    undo: !!stage.undo,
  };
}

// 📎 Adjuntos de la nómina: el comprobante de las transferencias, la cartola
// del banco o lo que respalde el pago. Es `AttachmentsModal` con la nómina
// como dueña; lo abre "📎 Adjuntos" del menú ⋯ del encabezado, que es quien
// lleva el estado.
export function PayrollAttachments({ payroll, onChanged, open, onClose }) {
  const toast = useToast();
  if (!open) return null;
  return (
    <AttachmentsModal
      title={`Adjuntos · ${payroll.name}`}
      owner={payroll}
      target={payrollAttachments}
      renderProgress={(stage) => <ProgressOverlay info={progressInfo(stage)} />}
      onClose={onClose}
      onSaved={async (message) => {
        toast.success(message);
        await onChanged?.();
      }}
    />
  );
}
