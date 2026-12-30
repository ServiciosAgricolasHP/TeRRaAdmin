// Un campo de pocas opciones como botones en vez de un desplegable: se elige
// de un toque y la opción activa se ve sin abrir nada. Para dos o tres
// opciones; con más, un `Select`.
export default function SegmentedField({ label, value, onChange, options, hint }) {
  return (
    <div className="block">
      {label && <span className="mb-1 block text-sm text-[var(--color-muted)]">{label}</span>}
      <div className="flex rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] p-0.5">
        {options.map((option) => {
          const active = String(option.value) === String(value ?? "");
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              className={`min-h-[32px] flex-1 rounded px-2 py-1.5 text-sm transition-colors ${
                active
                  ? "bg-[var(--color-accent)] font-medium text-[var(--color-accent-fg)]"
                  : "text-[var(--color-muted)] hover:bg-[var(--color-accent-soft)] hover:text-[var(--color-accent)]"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {hint && <p className="mt-1 text-[11px] text-[var(--color-muted)]">{hint}</p>}
    </div>
  );
}
