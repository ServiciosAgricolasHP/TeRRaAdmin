import { useState } from "react";

// Una sección de la ficha que se pliega: el título y un resumen en el
// encabezado, y el contenido debajo mientras está abierta.
export default function FoldSection({ title, summary, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] p-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-[32px] w-full items-center justify-between gap-3 text-left"
      >
        <h3 className="shrink-0 text-sm font-semibold">{title}</h3>
        <span className="flex min-w-0 items-center gap-2 text-xs text-[var(--color-muted)]">
          <span className="truncate">{summary}</span>
          <span aria-hidden="true">{open ? "▾" : "▸"}</span>
        </span>
      </button>
      {open && <div className="mt-3">{children}</div>}
    </section>
  );
}
