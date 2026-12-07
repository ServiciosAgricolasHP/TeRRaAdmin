import { useEffect, useRef, useState } from "react";
import Modal, { ModalCloseButton } from "../Modal";
import { useCaptureActions } from "../../hooks/useCaptureActions";
import { attempt } from "../../utils/attempt";
import { qrImageUrls } from "../../utils/qrImages";
import { workerCardOf, workerCardText } from "../../utils/workerCard";
import WorkerShareCard from "./WorkerShareCard";

const NO_URLS = {};

// La ficha para compartir de un trabajador, con lo guardado: se copia como
// imagen (en el tema claro), se baja en PNG o se copia como texto. `unsaved`
// avisa que la ficha tiene cambios que la imagen no muestra.
export default function WorkerShareModal({ worker, unsaved = false, onClose }) {
  const card = workerCardOf(worker);
  const codesKey = card.qrCodes.join("\n");
  const [qr, setQr] = useState({ key: "", urls: NO_URLS, failed: false });
  const cardRef = useRef(null);
  const { busy, copy, download, copyText } = useCaptureActions();

  useEffect(() => {
    if (!codesKey) return;
    let cancelled = false;
    attempt(() => qrImageUrls(codesKey.split("\n"))).then(({ value, error }) => {
      if (!cancelled) setQr({ key: codesKey, urls: value || NO_URLS, failed: !!error });
    });
    return () => {
      cancelled = true;
    };
  }, [codesKey]);

  const qrLoaded = qr.key === codesKey;
  const ready = !codesKey || qrLoaded;
  const btn =
    "min-h-[32px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--color-accent-soft)] disabled:opacity-50";

  return (
    <Modal
      open
      onClose={onClose}
      busy={!!busy}
      title="Ficha para compartir"
      footer={
        <>
          <ModalCloseButton className={`${btn} mr-auto`}>Cerrar</ModalCloseButton>
          <button type="button" onClick={() => copyText(workerCardText(card))} disabled={!!busy} className={btn}>
            Copiar texto
          </button>
          <button
            type="button"
            onClick={() => download(cardRef.current, `ficha-${card.rut}.png`)}
            disabled={!ready || !!busy}
            className={btn}
          >
            ⬇ PNG
          </button>
          <button
            type="button"
            onClick={() => copy(cardRef.current)}
            disabled={!ready || !!busy}
            className="min-h-[32px] rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-50"
          >
            {busy === "copy" ? "Copiando…" : "📋 Copiar imagen"}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-[var(--color-muted)]">
          El nombre, el RUT, la cuenta donde cobra y sus QR. Sin datos personales ni contratos.
        </p>
        {unsaved && (
          <p className="rounded-md border border-[var(--color-warning)] bg-[var(--color-warning-soft)] px-3 py-2 text-xs">
            La ficha tiene cambios sin guardar: la imagen muestra lo guardado.
          </p>
        )}
        {!card.account && card.qrCodes.length === 0 && (
          <p className="text-xs text-[var(--color-muted)]">Sin cuenta bancaria ni QR: lleva solo el nombre y el RUT.</p>
        )}
        {qrLoaded && qr.failed && (
          <p className="text-xs text-[var(--color-danger)]">No se pudieron dibujar los QR: la imagen lleva solo sus códigos.</p>
        )}
        <div className="flex justify-center">
          <div ref={cardRef} className="inline-block">
            <WorkerShareCard card={card} qrUrls={qr.urls} qrFailed={qrLoaded && qr.failed} />
          </div>
        </div>
      </div>
    </Modal>
  );
}
