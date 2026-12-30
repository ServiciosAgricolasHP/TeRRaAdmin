import { titleCase } from "../../../services/transportsService";
import { fmtCurrency } from "../../../utils/format";
import TripStatePill, { ApproachTag } from "./TripStatePill";

const NONE = [];

// Las vueltas del día en escritorio. Una vuelta pagada ya no se edita ni se
// elimina: su resumen la tiene contada.
export default function DayTripsTable({ trips = NONE, carrierById, readOnly = false, onEdit, onDelete }) {
  return (
    <div className="overflow-x-auto rounded-md border border-[var(--color-border)]">
      <table className="w-full text-xs">
        <thead className="bg-[var(--color-surface-2)] text-left text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
          <tr>
            <th className="px-2 py-1.5">Transp.</th>
            <th className="px-2 py-1.5">Vehículo</th>
            <th className="px-2 py-1.5">Recorrido</th>
            <th className="px-2 py-1.5 text-right">Pers</th>
            <th className="px-2 py-1.5 text-right">Vlts</th>
            <th className="px-2 py-1.5 text-right">Tarifa</th>
            <th className="px-2 py-1.5 text-right">Monto</th>
            <th className="px-2 py-1.5">Estado</th>
            <th className="w-[70px] px-2 py-1.5"></th>
          </tr>
        </thead>
        <tbody>
          {trips.map((trip) => {
            const carrier = carrierById.get(trip.carrierId);
            const paid = trip.status === "paid";
            return (
              <tr key={trip.id} className="border-t border-[var(--color-border)] hover:bg-[var(--color-surface-2)]">
                <td className="whitespace-nowrap px-2 py-1.5">
                  <span className="font-medium">{carrier ? carrier.alias : "—"}</span>
                  {trip.kind === "approach" && <ApproachTag />}
                </td>
                <td className="px-2 py-1.5">{trip.vehicleAlias || "—"}</td>
                <td className="max-w-[200px] truncate whitespace-nowrap px-2 py-1.5">
                  {titleCase(trip.lugar) || "—"}
                  {trip.destino && <span className="text-[var(--color-muted)]"> → {titleCase(trip.destino)}</span>}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums">{trip.personCount ?? "—"}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{trip.qty}</td>
                <td className="px-2 py-1.5 whitespace-nowrap text-right tabular-nums">{fmtCurrency(trip.rate)}</td>
                <td className="px-2 py-1.5 whitespace-nowrap text-right font-semibold tabular-nums">
                  {fmtCurrency(trip.amount)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5">
                  <TripStatePill paid={paid} />
                </td>
                <td className="px-2 py-1.5">
                  {!readOnly && !paid && (
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(trip)}
                        title="Editar la vuelta"
                        className="min-h-[32px] rounded px-1.5 text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]"
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(trip)}
                        title="Eliminar la vuelta"
                        className="min-h-[32px] rounded px-1.5 text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
                      >
                        🗑
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
