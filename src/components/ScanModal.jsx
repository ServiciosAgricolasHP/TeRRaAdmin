import Modal from "./Modal";
import { CornerEditor } from "./scanModal/CornerEditor";
import { useScan } from "./scanModal/useScan";
import { SCAN_FILTERS } from "../utils/scanImage";

const BTN =
  "min-h-9 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm hover:bg-[var(--color-surface-2)] disabled:opacity-50";
const PRIMARY =
  "min-h-9 rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-50";

// Limpia una foto de un documento antes de subirla, como un escáner: busca
// la hoja, deja ajustar sus esquinas, la endereza, deja el papel blanco y
// pone derechas las filas y columnas de una tabla (`useScan`). `onScanned({ blob, name, contentType })` recibe la hoja
// limpia; `onKeep` sube la foto tal cual y `onSkip` (el ✕) no la sube.
// `position` y `total` cuentan las fotos de una tanda.
export function ScanModal({ file, position, total, onScanned, onKeep, onSkip }) {
  const { backToEdges, busy, chooseFilter, error, filter, fitWholePhoto, photo, result, setCorners, step, straighten, toggleStraighten, toResult } =
    useScan(file);
  const title = `✨ Limpiar la foto${total > 1 ? ` (${position} de ${total})` : ""}`;
  const save = () => result && onScanned({ blob: result.blob, name: file.name, contentType: "image/jpeg" });

  let body;
  if (!photo) {
    body = error ? null : <div className="h-[55vh] animate-pulse rounded-md bg-[var(--color-surface-2)]" />;
  } else if (step === "edges") {
    body = (
      <>
        <p className="mb-2 text-xs text-[var(--color-muted)]">
          {photo.found
            ? "Revisa que las esquinas calcen con la hoja. Se mueven arrastrándolas."
            : "No se encontró la hoja en la foto: arrastra las esquinas hasta sus bordes."}
        </p>
        <CornerEditor canvas={photo.canvas} corners={photo.corners} onChange={setCorners} />
        <div className="mt-2 flex justify-center">
          <button type="button" className={BTN} disabled={busy} onClick={fitWholePhoto}>
            ⤢ Toda la foto
          </button>
        </div>
      </>
    );
  } else {
    body = (
      <>
        <div className="mb-3 flex flex-wrap justify-center gap-2">
          {SCAN_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              disabled={busy}
              onClick={() => chooseFilter(f.id)}
              className={`min-h-9 rounded-full border px-3 py-1 text-sm disabled:opacity-50 ${
                filter === f.id
                  ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]"
                  : "border-[var(--color-border)] hover:bg-[var(--color-surface-2)]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="mb-3 flex flex-col items-center">
          <label
            className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-sm"
            title="Deja horizontales las filas y verticales las columnas de una tabla, aunque la foto se haya sacado en ángulo o la hoja esté curvada"
          >
            <input type="checkbox" checked={straighten} disabled={busy} onChange={toggleStraighten} />
            📐 Enderezar las líneas
          </label>
          {straighten && result && !result.straightened && !busy && (
            <p className="text-xs text-[var(--color-muted)]">No se encontraron las líneas de una tabla: la hoja queda como está.</p>
          )}
        </div>
        {result && (
          <img
            src={result.url}
            alt="La hoja limpia"
            className={`mx-auto max-h-[55vh] max-w-full rounded-md border border-[var(--color-border)] object-contain ${busy ? "opacity-60" : ""}`}
          />
        )}
      </>
    );
  }

  return (
    <Modal
      open
      size="lg"
      busy={busy}
      onClose={onSkip}
      title={title}
      footer={
        <>
          {step === "result" && (
            <button type="button" className={`${BTN} mr-auto`} disabled={busy} onClick={backToEdges}>
              ◀ Esquinas
            </button>
          )}
          <button type="button" className={BTN} disabled={busy} onClick={onKeep} title="Subir la foto como se sacó, sin limpiarla">
            Mantener original
          </button>
          {step === "edges" ? (
            <button type="button" className={PRIMARY} disabled={busy || !photo} onClick={toResult}>
              Siguiente ▶
            </button>
          ) : (
            <button type="button" className={PRIMARY} disabled={busy || !result} onClick={save}>
              Usar esta
            </button>
          )}
        </>
      }
    >
      {error && <p className="mb-2 text-sm text-[var(--color-danger)]">{error}</p>}
      {body}
    </Modal>
  );
}
