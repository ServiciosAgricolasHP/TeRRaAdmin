// Un bloque de un formulario: su título y los campos adentro, en una columna
// en el teléfono y en varias desde `sm`. Agrupa los campos por lo que
// responden, así un formulario largo se lee de un vistazo.
const COLUMNS = {
  1: "sm:grid-cols-1",
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
};

export default function FormSection({ title, hint, columns = 2, children }) {
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-2 border-b border-[var(--color-border)] pb-1">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted)]">{title}</h3>
        {hint && <span className="text-[11px] text-[var(--color-muted)]">{hint}</span>}
      </div>
      <div className={`grid grid-cols-1 gap-3 ${COLUMNS[columns] || COLUMNS[2]}`}>{children}</div>
    </section>
  );
}
