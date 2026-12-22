const TONES = {
  success: "bg-[var(--color-success-soft)] text-[var(--color-success)]",
  warning: "bg-[var(--color-warning-soft)] text-[var(--color-warning)]",
  danger: "bg-[var(--color-danger-soft)] text-[var(--color-danger)]",
  muted: "bg-[var(--color-surface-2)] text-[var(--color-muted)]",
};

// Un estado (de una ficha, de un link) con el color de su tono.
export default function StatusChip({ tone = "muted", children }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONES[tone] || TONES.muted}`}>{children}</span>;
}
