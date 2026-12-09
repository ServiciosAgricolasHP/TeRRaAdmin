import Modal, { ModalCloseButton } from "../../components/Modal";
import { AttachmentsPanel } from "../../components/AttachmentsPanel";
import { useIsMobile } from "../../hooks/useIsMobile";
import { useCycleDetail } from "./CycleDetailContext";
import { useDayAttachments } from "./useDayAttachments";

// Anotación de un día de la labor, con sus fotos y documentos (la planilla de
// asistencia, por ejemplo) y el paso al día anterior y al siguiente que
// tengan algo. Los adjuntos se guardan apenas se suben; el texto, con Guardar.
export function DayNoteModal() {
  const {
    closeDayNote,
    cycle,
    cycleWrite,
    dayNoteBusy,
    dayNoteDirty,
    editingDayNote,
    editingDayNoteText,
    goToDayNote,
    hasNextDayNote,
    hasPrevDayNote,
    readOnly,
    saveDayNote,
    setCycle,
    setEditingDayNoteText,
  } = useCycleDetail();
  const isMobile = useIsMobile();
  const { files, uploads } = useDayAttachments({ cycle, cycleWrite, editingDayNote, setCycle });
  const busy = dayNoteBusy || uploads.busy;
  const stepTitle = (label) => (dayNoteDirty ? "Guarda la anotación antes de cambiar de día" : label);
  return (
    <Modal
      open={!!editingDayNote}
      onClose={closeDayNote}
      dirty={dayNoteDirty}
      busy={uploads.busy}
      size="lg"
      title={editingDayNote ? (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => goToDayNote(-1)}
            disabled={!hasPrevDayNote || dayNoteDirty || busy}
            title={stepTitle("Día anterior")}
            aria-label="Día anterior"
            className="min-h-8 min-w-8 rounded px-1.5 py-0.5 text-[var(--color-muted)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-text)] disabled:opacity-30 disabled:hover:bg-transparent"
          >
            ◀
          </button>
          <span>
            Anotación del {editingDayNote.date} · {cycle?.labors?.find((l) => l.id === editingDayNote.laborId)?.name || ""}
          </span>
          <button
            type="button"
            onClick={() => goToDayNote(1)}
            disabled={!hasNextDayNote || dayNoteDirty || busy}
            title={stepTitle("Día siguiente")}
            aria-label="Día siguiente"
            className="min-h-8 min-w-8 rounded px-1.5 py-0.5 text-[var(--color-muted)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-text)] disabled:opacity-30 disabled:hover:bg-transparent"
          >
            ▶
          </button>
        </div>
      ) : "Anotación"}
      footer={(
        <>
          <ModalCloseButton
            disabled={busy}
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--color-accent-soft)] disabled:opacity-60"
          >
            {readOnly ? "Cerrar" : "Cancelar"}
          </ModalCloseButton>
          {!readOnly && (
            <button
              type="button"
              onClick={saveDayNote}
              disabled={busy}
              className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-60"
            >
              {dayNoteBusy ? "..." : "Guardar"}
            </button>
          )}
        </>
      )}
    >
      <textarea
        value={editingDayNoteText}
        onChange={(e) => setEditingDayNoteText(e.target.value)}
        disabled={readOnly}
        autoFocus={!isMobile}
        placeholder="Ej: día con lluvia leve, solo media jornada, etc."
        rows={4}
        className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)] disabled:opacity-70"
      />
      <p className="mt-1 text-[11px] text-[var(--color-muted)]">
        {readOnly
          ? "El ciclo está cerrado: la anotación y sus adjuntos se ven, pero no se cambian."
          : "La anotación y sus adjuntos son de esta labor: otras labores del mismo día no los ven. Dejar el texto vacío y guardar lo elimina; las fotos y documentos se guardan apenas se suben."}
      </p>
      <div className="mt-4 border-t border-[var(--color-border)] pt-4">
        {readOnly && files.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">Este día no tiene fotos ni documentos.</p>
        ) : (
          <AttachmentsPanel attachments={files} uploads={uploads} readOnly={readOnly} />
        )}
      </div>
    </Modal>
  );
}
