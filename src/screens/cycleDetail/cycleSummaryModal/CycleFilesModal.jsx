import { useState } from "react";
import Modal, { ModalCloseButton } from "../../../components/Modal";
import { AttachmentRow } from "../../../components/AttachmentsPanel";
import { FileViewer } from "../../../components/FileViewer";
import { useToast } from "../../../contexts/ToastContext";
import { printCycleFiles } from "../../../services/cycleAttachments";
import { attempt } from "../../../utils/attempt";
import { errorText } from "../../../utils/errorText";

const BTN =
  "min-h-9 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm hover:bg-[var(--color-surface-2)] disabled:opacity-50";

// Las fotos y documentos de las anotaciones del día de un ciclo (`cycleFiles`,
// `utils/cycleAttachments.js`), agrupados por día del más viejo al más nuevo,
// con la labor de cada uno. Es para ver: se adjuntan en la anotación del día
// de la grilla. El visor recorre todos seguidos, y 🖨 Imprimir las fotos las
// imprime todas, una por hoja.
export function CycleFilesModal({ cycleLabel, files, onClose }) {
  const toast = useToast();
  const [viewing, setViewing] = useState(null);
  const [printing, setPrinting] = useState(false);
  const photos = files.filter((f) => f.contentType?.startsWith("image/")).length;
  const groups = [];
  files.forEach((file, index) => {
    const last = groups[groups.length - 1];
    if (last && last.key === file.groupKey) last.items.push({ file, index });
    else groups.push({ key: file.groupKey, label: file.groupLabel, items: [{ file, index }] });
  });

  const print = async () => {
    setPrinting(true);
    const { error: err } = await attempt(() => printCycleFiles(files, `Adjuntos — ${cycleLabel}`));
    if (err) toast.error(errorText(err));
    setPrinting(false);
  };

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={`📎 Adjuntos — ${cycleLabel}`}
      footer={
        <>
          {photos > 0 && (
            <button type="button" className={`${BTN} mr-auto`} disabled={printing} onClick={print}>
              {printing ? "Preparando..." : `🖨 Imprimir las fotos (${photos})`}
            </button>
          )}
          <ModalCloseButton className={BTN}>Cerrar</ModalCloseButton>
        </>
      }
    >
      {files.length === 0 ? (
        <p className="text-sm text-[var(--color-muted)]">
          Este ciclo no tiene fotos ni documentos. Se adjuntan en la anotación de cada día, desde el encabezado del día en la grilla.
        </p>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <section key={group.key}>
              <h3 className="mb-1.5 text-sm font-semibold">{group.label}</h3>
              <div className="divide-y divide-[var(--color-border)] rounded-md border border-[var(--color-border)]">
                {group.items.map(({ file, index }) => (
                  <AttachmentRow key={file.id} attachment={{ ...file, context: file.laborName }} onOpen={() => setViewing(index)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {viewing !== null && files.length > 0 && <FileViewer files={files} startIndex={viewing} onClose={() => setViewing(null)} />}
    </Modal>
  );
}
