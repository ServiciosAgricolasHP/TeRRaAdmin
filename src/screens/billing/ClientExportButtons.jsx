const BTN = "min-h-[28px] rounded border border-[var(--color-border)] bg-[var(--color-surface-2)] px-1.5 py-0.5 text-[11px] font-normal hover:bg-[var(--color-accent)] hover:text-[var(--color-accent-fg)] disabled:opacity-60";

// Copiar, bajar o imprimir la infografía de un solo cliente, en la franja de su
// nombre. `onExport(accion)` corre la acción y `busy` es la que está en curso
// de ESE cliente, así los botones de los demás siguen disponibles.
export function ClientExportButtons({ onExport, busy }) {
  return (
    <span className="ml-2 inline-flex gap-1 align-middle">
      <button
        type="button"
        onClick={() => onExport("copy")}
        disabled={!!busy}
        className={BTN}
        title="Copiar como imagen lo que debe este cliente"
      >
        {busy === "copy" ? "…" : "📋 Copiar"}
      </button>
      <button
        type="button"
        onClick={() => onExport("png")}
        disabled={!!busy}
        className={BTN}
        title="Descargar como PNG lo que debe este cliente"
      >
        {busy === "png" ? "…" : "📥"}
      </button>
      <button
        type="button"
        onClick={() => onExport("print")}
        disabled={!!busy}
        className={BTN}
        title="Imprimir lo que debe este cliente"
      >
        🖨
      </button>
    </span>
  );
}
