import { useMemo } from "react";
import Modal from "../../components/Modal";
import ConfirmDialog from "../../components/ConfirmDialog";
import { TripEditModal } from "../../components/TripEditModal";
import { useCarriers } from "../../contexts/CarriersContext";
import { useIsMobile } from "../../hooks/useIsMobile";
import { fmtCurrency } from "../../utils/format";
import { formatDayLabel } from "../../utils/dates";
import DayPicker from "./transportsModal/DayPicker";
import DayTripCard from "./transportsModal/DayTripCard";
import DayTripsTable from "./transportsModal/DayTripsTable";
import { useTripsByDay } from "./useTripsByDay";

const NONE = [];

// Un total del encabezado: las vueltas del ciclo, lo que suman y lo que queda
// por pagar.
function Stat({ label, value, tone = "" }) {
  return (
    <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-2.5 py-1.5 sm:min-w-[140px]">
      <div className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">{label}</div>
      <div className={`font-semibold tabular-nums ${tone}`}>{value}</div>
    </div>
  );
}

// Las vueltas de transporte del ciclo, día por día: la lista de días con su
// total y, del día elegido, sus vueltas para agregar, editar o eliminar.
export default function TransportsModal({ open, onClose, cycle, faena, subfaena, days = NONE, readOnly = false }) {
  const { activeCarriers } = useCarriers();
  const isMobile = useIsMobile();
  const {
    confirmDel,
    dayTrips,
    editing,
    handleDelete,
    handleSave,
    loaded,
    loading,
    selectedDate,
    setConfirmDel,
    setEditing,
    setSelectedDate,
    total,
    totalsByDate,
    trips,
    tripsByDate,
  } = useTripsByDay({ open, cycle, faena, subfaena, days });
  const carrierById = useMemo(() => new Map(activeCarriers.map((c) => [c.id, c])), [activeCarriers]);
  const pending = useMemo(
    () => trips.filter((t) => t.status !== "paid").reduce((s, t) => s + (Number(t.amount) || 0), 0),
    [trips],
  );
  const addTrip = () => setEditing({ mode: "new", date: selectedDate });

  return (
    <>
      <Modal section="Vueltas del ciclo" open={open} onClose={onClose} title={`🚐 Transportes — ${cycle?.label || ""}`} size="xl">
        <div className="mb-3 grid grid-cols-3 gap-2 text-sm sm:flex sm:flex-wrap">
          <Stat label="Vueltas" value={trips.length} />
          <Stat label="Total" value={fmtCurrency(total)} />
          <Stat
            label="Por pagar"
            value={fmtCurrency(pending)}
            tone={pending > 0 ? "text-[var(--color-warning)]" : "text-[var(--color-muted)]"}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:min-h-[360px] sm:grid-cols-12">
          <div className="sm:col-span-3">
            <DayPicker
              days={days}
              selectedDate={selectedDate}
              onSelect={setSelectedDate}
              totalsByDate={totalsByDate}
              tripsByDate={tripsByDate}
            />
          </div>

          <div className="space-y-2 sm:col-span-9">
            {selectedDate ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-medium">
                    {formatDayLabel(selectedDate)}
                    <span className="ml-2 text-xs font-normal text-[var(--color-muted)]">
                      {dayTrips.length} vuelta{dayTrips.length === 1 ? "" : "s"} ·{" "}
                      <span className="tabular-nums">{fmtCurrency(totalsByDate[selectedDate] || 0)}</span>
                    </span>
                  </h3>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={addTrip}
                      disabled={!loaded}
                      className="min-h-[32px] w-full rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-xs font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-50 sm:w-auto"
                    >
                      + Agregar vuelta
                    </button>
                  )}
                </div>

                {loading || !loaded ? (
                  <div className="py-6 text-center text-xs text-[var(--color-muted)]">Cargando...</div>
                ) : dayTrips.length === 0 ? (
                  <div className="rounded-md border border-dashed border-[var(--color-border)] py-6 text-center text-xs text-[var(--color-muted)]">
                    <p>Sin vueltas este día</p>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={addTrip}
                        className="mt-2 min-h-[32px] rounded-md border border-[var(--color-accent)] px-3 py-1 text-xs font-medium text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]"
                      >
                        + Agregar la primera
                      </button>
                    )}
                  </div>
                ) : isMobile ? (
                  <div className="space-y-2">
                    {dayTrips.map((trip) => (
                      <DayTripCard
                        key={trip.id}
                        trip={trip}
                        carrier={carrierById.get(trip.carrierId)}
                        readOnly={readOnly}
                        onEdit={(t) => setEditing({ mode: "edit", trip: t })}
                        onDelete={setConfirmDel}
                      />
                    ))}
                  </div>
                ) : (
                  <DayTripsTable
                    trips={dayTrips}
                    carrierById={carrierById}
                    readOnly={readOnly}
                    onEdit={(t) => setEditing({ mode: "edit", trip: t })}
                    onDelete={setConfirmDel}
                  />
                )}
              </>
            ) : (
              <div className="py-8 text-center text-sm text-[var(--color-muted)]">Selecciona un día</div>
            )}
          </div>
        </div>
      </Modal>

      <TripEditModal
        open={!!editing}
        onClose={() => setEditing(null)}
        trip={editing?.mode === "edit" ? editing.trip : null}
        carriers={activeCarriers}
        days={days}
        defaultDate={editing?.mode === "new" ? editing.date : selectedDate}
        cycleId={cycle?.id}
        labors={cycle?.labors}
        recentTrips={trips}
        onSave={handleSave}
      />

      <ConfirmDialog
        open={!!confirmDel}
        onCancel={() => setConfirmDel(null)}
        onConfirm={handleDelete}
        title="Eliminar vuelta"
        message="¿Eliminar esta vuelta? Solo se pueden eliminar vueltas pendientes."
      />
    </>
  );
}
