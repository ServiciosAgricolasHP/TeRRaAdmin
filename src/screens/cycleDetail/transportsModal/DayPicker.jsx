import { useIsMobile } from "../../../hooks/useIsMobile";
import { fmtCurrency } from "../../../utils/format";
import { formatDayLabel } from "../../../utils/dates";

const NONE = [];
const NO_TOTALS = {};

// Los días del ciclo con lo que lleva cada uno: en el teléfono una fila de
// chips que se desplaza y en escritorio una columna. El día elegido queda
// marcado con el color de acento.
export default function DayPicker({ days = NONE, selectedDate, onSelect, totalsByDate = NO_TOTALS, tripsByDate }) {
  const isMobile = useIsMobile();
  const countOf = (day) => (tripsByDate?.get(day) || []).length;

  if (isMobile) {
    return (
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" style={{ WebkitOverflowScrolling: "touch" }}>
        {days.map((day) => {
          const active = day === selectedDate;
          const count = countOf(day);
          const total = totalsByDate[day] || 0;
          return (
            <button
              key={day}
              type="button"
              onClick={() => onSelect(day)}
              className={`min-h-[44px] shrink-0 rounded-lg border px-2.5 py-1 text-left transition-colors ${
                active
                  ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]"
                  : "border-[var(--color-border)] hover:bg-[var(--color-surface-2)]"
              }`}
            >
              <div className="text-xs font-medium">{formatDayLabel(day)}</div>
              <div className="text-[10px] tabular-nums text-[var(--color-muted)]">
                {count > 0 ? `${count} · ${fmtCurrency(total)}` : "sin vueltas"}
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="max-h-[60vh] overflow-auto rounded-md border border-[var(--color-border)]">
      {days.map((day) => {
        const active = day === selectedDate;
        const count = countOf(day);
        const total = totalsByDate[day] || 0;
        return (
          <button
            key={day}
            type="button"
            onClick={() => onSelect(day)}
            className={`flex w-full items-center justify-between gap-2 border-b border-l-2 border-b-[var(--color-border)] px-3 py-2 text-left transition-colors ${
              active
                ? "border-l-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]"
                : "border-l-transparent hover:bg-[var(--color-surface-2)]"
            }`}
          >
            <div className="min-w-0">
              <div className="text-sm font-medium">{formatDayLabel(day)}</div>
              <div className="text-[10px] text-[var(--color-muted)]">
                {count > 0 ? `${count} vuelta${count === 1 ? "" : "s"}` : "sin vueltas"}
              </div>
            </div>
            {total > 0 && <div className="shrink-0 text-xs tabular-nums">{fmtCurrency(total)}</div>}
          </button>
        );
      })}
    </div>
  );
}
