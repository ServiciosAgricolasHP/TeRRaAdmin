import { titleCase } from "../../../services/transportsService";
import { fmtCurrency } from "../../../utils/format";
import TripStatePill, { ApproachTag } from "./TripStatePill";

// Una vuelta del día en el teléfono: la misma información de la tabla, sin
// desplazarse a lo ancho.
export default function DayTripCard({ trip, carrier, readOnly = false, onEdit, onDelete }) {
  const paid = trip.status === "paid";
  return (
    <div className="space-y-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2.5 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">
            {carrier ? carrier.alias : "—"}
            {trip.kind === "approach" && <ApproachTag />}
          </div>
          <div className="truncate text-xs text-[var(--color-muted)]">{trip.vehicleAlias || "sin vehículo"}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-semibold tabular-nums text-[var(--color-accent)]">{fmtCurrency(trip.amount)}</div>
          <TripStatePill paid={paid} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs">
        <div className="col-span-2">
          <span className="text-[var(--color-muted)]">Recorrido: </span>
          {titleCase(trip.lugar) || "—"}
          {trip.destino && <span className="text-[var(--color-muted)]"> → {titleCase(trip.destino)}</span>}
        </div>
        <div>
          <span className="text-[var(--color-muted)]">Personas: </span>
          <span className="tabular-nums">{trip.personCount ?? "—"}</span>
        </div>
        <div>
          <span className="text-[var(--color-muted)]">Vueltas: </span>
          <span className="tabular-nums">{trip.qty}</span>
        </div>
        <div className="col-span-2">
          <span className="text-[var(--color-muted)]">Tarifa: </span>
          <span className="tabular-nums">{fmtCurrency(trip.rate)}</span>
        </div>
      </div>

      {!readOnly && !paid && (
        <div className="flex justify-end gap-1 border-t border-[var(--color-border)] pt-1.5">
          <button
            type="button"
            onClick={() => onEdit(trip)}
            className="min-h-[32px] rounded px-2 py-0.5 text-xs text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]"
          >
            Editar
          </button>
          <button
            type="button"
            onClick={() => onDelete(trip)}
            className="min-h-[32px] rounded px-2 py-0.5 text-xs text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
          >
            Eliminar
          </button>
        </div>
      )}
    </div>
  );
}
