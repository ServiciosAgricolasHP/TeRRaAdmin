import Modal, { ModalCloseButton } from "./Modal";
import { AttachmentsPanel } from "./AttachmentsPanel";
import { useAttachments } from "../hooks/useAttachments";

const BTN =
  "min-h-9 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm hover:bg-[var(--color-surface-2)] disabled:opacity-50";

// Fotos y PDF de un documento (`owner`: un vencimiento, una nómina, un resumen
// de transporte), como un comprobante de pago, una factura o la foto de un
// cheque, con el `target` de su colección (`services/attachments.js`). El
// recuadro, la lista y el visor son los de `AttachmentsPanel`.
// `renderProgress(stage)` dibuja el avance a la manera de la pantalla; sin él,
// una barra en el modal. `scope` acota lo que se ve y lo que se sube a una
// parte del documento (un abono de un resumen): `filter` elige los adjuntos
// que se listan, `extra` va en la ficha de cada archivo nuevo y `contextOf(a)`
// dice de dónde viene cada uno.
export function AttachmentsModal({ title, owner, target, scope, onClose, onSaved, renderProgress }) {
  const uploads = useAttachments({ target, owner, extra: scope?.extra, onSaved });
  const all = owner.attachments || [];
  const shown = scope?.filter ? all.filter(scope.filter) : all;
  const attachments = scope?.contextOf ? shown.map((a) => ({ ...a, context: scope.contextOf(a) })) : shown;

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      busy={uploads.busy}
      title={title}
      footer={<ModalCloseButton className={BTN}>Cerrar</ModalCloseButton>}
    >
      <AttachmentsPanel attachments={attachments} uploads={uploads} renderProgress={renderProgress} />
    </Modal>
  );
}
