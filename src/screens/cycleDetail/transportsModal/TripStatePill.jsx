// El estado de una vuelta: pagada o pendiente de pago.
export default function TripStatePill({ paid }) {
  return paid ? (
    <span className="rounded-full bg-[var(--color-success-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-success)]">
      pagado
    </span>
  ) : (
    <span className="rounded-full bg-[var(--color-warning-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-warning)]">
      pendiente
    </span>
  );
}

// La marca de una vuelta de acercamiento, que no es una vuelta del día.
export function ApproachTag() {
  return (
    <span className="ml-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-2)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted)]">
      acercamiento
    </span>
  );
}
