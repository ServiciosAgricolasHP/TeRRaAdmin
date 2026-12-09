import { useEffect, useEffectEvent, useRef, useState } from "react";
import ConfirmDialog from "./ConfirmDialog";
import { ProgressBar } from "./ProgressBar";
import { useIsMobile } from "../hooks/useIsMobile";
import { attachmentSummary, transferFiles } from "../utils/attachments";
import { FileViewer } from "./FileViewer";
import { ScanModal } from "./ScanModal";
import { useFileUrl } from "../hooks/useFileUrl";

const ACCEPT = "image/*,application/pdf";
const BTN =
  "min-h-9 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm hover:bg-[var(--color-surface-2)] disabled:opacity-50";

// Una fila de una lista de adjuntos: la miniatura de una imagen o el ícono de
// un PDF y el nombre, que abren el visor, y debajo de dónde viene (`context`),
// el tamaño, el día y quién lo subió. El enlace de la miniatura se pide al
// mostrarse. Sin `onRemove`, la fila es solo para ver.
export function AttachmentRow({ attachment, disabled, onOpen, onRemove }) {
  const image = attachment.contentType?.startsWith("image/");
  const { url, failed } = useFileUrl(image ? attachment.path : null);
  return (
    <div className="flex items-center gap-3 px-3 py-2 text-sm">
      <button
        type="button"
        title="Ver"
        aria-label={`Ver ${attachment.name}`}
        onClick={onOpen}
        className={`flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] text-2xl ${
          image && !url && !failed ? "animate-pulse" : ""
        }`}
      >
        {image && url ? <img src={url} alt="" className="h-full w-full object-cover" /> : image ? null : "📄"}
      </button>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onOpen} className="block max-w-full truncate text-left font-medium hover:underline" title={attachment.name}>
          {attachment.name}
        </button>
        <div className="text-xs text-[var(--color-muted)]">
          {[attachment.context, attachmentSummary(attachment)].filter(Boolean).join(" · ")}
        </div>
        {failed && <div className="text-xs text-[var(--color-danger)]">No se pudo abrir el archivo.</div>}
      </div>
      {onRemove && (
        <button
          type="button"
          title="Quitar adjunto"
          aria-label={`Quitar ${attachment.name}`}
          disabled={disabled}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--color-danger)] hover:bg-[var(--color-surface-2)] disabled:opacity-50"
          onClick={() => onRemove(attachment)}
        >
          ✕
        </button>
      )}
    </div>
  );
}

// El recuadro para subir, el avance y la lista de `attachments` con su visor.
// `uploads` es lo que devuelve `useAttachments` (hooks/): los archivos se
// suben apenas se eligen, se arrastran o se pegan (Ctrl+V, por ejemplo una
// imagen copiada de WhatsApp Web, o 📋 Pegar imagen en el teléfono). Con
// ✨ Limpiar las fotos marcado, cada foto pasa antes por el escáner
// (`ScanModal`). `renderProgress(stage)` dibuja el avance a la manera de la
// pantalla; sin él, una barra. Con `readOnly` (un ciclo cerrado) solo se ven:
// sin el recuadro para subir y sin quitar.
export function AttachmentsPanel({ attachments, uploads, renderProgress, readOnly = false }) {
  const isMobile = useIsMobile();
  const { busy, stage, rejected, add, pasteFromClipboard, remove, scan, setScan, scanPhoto, scanPosition, scanTotal, scanAnswered } = uploads;
  const [removing, setRemoving] = useState(null);
  const [viewing, setViewing] = useState(null); // índice del adjunto abierto en el visor
  const [dragging, setDragging] = useState(false);
  const pickRef = useRef(null);
  const cameraRef = useRef(null);
  const canReadClipboard = typeof navigator !== "undefined" && !!navigator.clipboard?.read;

  // Ctrl+V en cualquier parte del modal abierto, salvo con el visor o el
  // escáner encima.
  const onPaste = useEffectEvent((e) => {
    if (readOnly || viewing !== null || scanPhoto) return;
    const files = transferFiles(e.clipboardData);
    if (files.length === 0) return;
    e.preventDefault();
    add(files);
  });
  useEffect(() => {
    const handler = (e) => onPaste(e);
    window.addEventListener("paste", handler);
    return () => window.removeEventListener("paste", handler);
  }, []);

  const fromInput = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    add(files);
  };

  const drop = (e) => {
    e.preventDefault();
    setDragging(false);
    add(transferFiles(e.dataTransfer));
  };

  const confirmRemove = async () => {
    if (!removing) return;
    const attachment = removing;
    setRemoving(null);
    await remove(attachment);
  };

  return (
    <>
      {!readOnly && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
          className={`rounded-lg border-2 border-dashed p-4 text-center ${
            dragging ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)]" : "border-[var(--color-border)]"
          }`}
        >
          <div className="flex flex-wrap justify-center gap-2">
            {isMobile && (
              <button type="button" className={BTN} disabled={busy} onClick={() => cameraRef.current?.click()}>
                📷 Sacar foto
              </button>
            )}
            <button type="button" className={BTN} disabled={busy} onClick={() => pickRef.current?.click()}>
              📎 Elegir archivos
            </button>
            {canReadClipboard && (
              <button type="button" className={BTN} disabled={busy} onClick={pasteFromClipboard}>
                📋 Pegar imagen
              </button>
            )}
          </div>
          <p className="mt-2 text-xs text-[var(--color-muted)]">
            {isMobile
              ? "Fotos, imágenes y PDF, hasta 10 MB. Las fotos se achican antes de subirlas."
              : "Arrastra los archivos aquí o pega una imagen con Ctrl+V, como una copiada de WhatsApp Web. Fotos, imágenes y PDF, hasta 10 MB; las fotos se achican antes de subirlas."}{" "}
            Word y Excel se guardan como PDF primero.
          </p>
          <label className="mt-2 inline-flex min-h-8 cursor-pointer flex-wrap items-center justify-center gap-x-2 text-sm">
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <input type="checkbox" checked={scan} disabled={busy} onChange={(e) => setScan(e.target.checked)} />
              ✨ Limpiar las fotos
            </span>
            <span className="text-xs text-[var(--color-muted)]">(enderezar la hoja y dejarla en blanco)</span>
          </label>
          <input ref={pickRef} type="file" accept={ACCEPT} multiple hidden onChange={fromInput} />
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={fromInput} />
        </div>
      )}

      {stage &&
        (renderProgress ? (
          renderProgress(stage)
        ) : (
          <div className="mt-3">
            <ProgressBar label={stage.label} done={stage.done} total={stage.total} />
          </div>
        ))}
      {rejected.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-[var(--color-warning)]">
          {rejected.map((r, i) => (
            <li key={i}>⚠ {r}</li>
          ))}
        </ul>
      )}

      <h3 className={`mb-2 text-sm font-semibold ${readOnly ? "" : "mt-5"}`}>Adjuntos ({attachments.length})</h3>
      {attachments.length === 0 ? (
        <p className="text-sm text-[var(--color-muted)]">Todavía no hay adjuntos.</p>
      ) : (
        <div className="divide-y divide-[var(--color-border)] rounded-md border border-[var(--color-border)]">
          {attachments.map((a, i) => (
            <AttachmentRow key={a.id} attachment={a} disabled={busy} onOpen={() => setViewing(i)} onRemove={readOnly ? null : setRemoving} />
          ))}
        </div>
      )}

      {scanPhoto && (
        <ScanModal
          key={`${scanPosition}-${scanPhoto.name}`}
          file={scanPhoto}
          position={scanPosition}
          total={scanTotal}
          onScanned={(scanned) => scanAnswered({ scanned })}
          onKeep={() => scanAnswered({ kept: scanPhoto })}
          onSkip={() => scanAnswered()}
        />
      )}

      {viewing !== null && attachments.length > 0 && (
        <FileViewer files={attachments} startIndex={viewing} onClose={() => setViewing(null)} />
      )}

      <ConfirmDialog
        open={!!removing}
        title="Quitar adjunto"
        message={removing ? `¿Quitar ${removing.name}? El archivo se borra.` : ""}
        confirmLabel="Quitar"
        danger
        onConfirm={confirmRemove}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}
