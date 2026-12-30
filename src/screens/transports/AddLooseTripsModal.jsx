import { useEffect, useEffectEvent, useState } from "react";
import Modal, { ModalCloseButton } from "../../components/Modal";
import { paymentsService, titleCase, tripsService } from "../../services/transportsService";
import { useToast } from "../../contexts/ToastContext";
import { fmtCurrency, fmtShortDate } from "../../utils/format";
import { attempt } from "../../utils/attempt";
import { errorText } from "../../utils/errorText";

const EMPTY_SELECTION = new Set();

// Suma a un resumen las vueltas pendientes del mismo transportista que no
// están en ninguno: las que se olvidaron al generarlo. Se eligen de a una o
// todas juntas, y el pie muestra cuánto suman antes de agregarlas.
export default function AddLooseTripsModal({ open, onClose, payment, carrier, faenaById, subfaenaById, onAdded }) {
  const toast = useToast();
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(EMPTY_SELECTION);
  const [busy, setBusy] = useState(false);

  // Las vueltas pendientes del transportista que todavía no tienen resumen.
  const load = async () => {
    if (!payment?.carrierId) return;
    setSelected(EMPTY_SELECTION);
    setLoading(true);
    const { error: err } = await attempt(async () => {
      const all = await tripsService.listByCarrier(payment.carrierId, { onlyPending: true });
      const unlinked = all
        .filter((t) => !t.paymentId)
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      setTrips(unlinked);
    });
    if (err) toast.error("Error al buscar vueltas sueltas: " + errorText(err));
    setLoading(false);
  };

  const loadWhenOpen = useEffectEvent(() => load());
  useEffect(() => {
    if (open) loadWhenOpen();
  }, [open, payment?.carrierId]);

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelected(new Set(trips.map((t) => t.id)));
  const selectNone = () => setSelected(EMPTY_SELECTION);

  const handleAdd = async () => {
    if (selected.size === 0) return;
    setBusy(true);
    const { error: err } = await attempt(async () => {
      await paymentsService.editSummaryTrips(payment.id, { addTripIds: [...selected] });
      setSelected(EMPTY_SELECTION);
      await onAdded?.();
      toast.success(selected.size === 1 ? "Vuelta agregada al resumen" : "Vueltas agregadas al resumen");
      onClose();
    });
    if (err) toast.error("Error al agregar: " + errorText(err));
    setBusy(false);
  };

  const selectedTotal = trips.filter((t) => selected.has(t.id)).reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const pendingTotal = trips.reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const carrierName = carrier?.alias || "Este transportista";

  return (
    <Modal
      section="Agregar vuelta suelta"
      open={open}
      onClose={onClose}
      busy={busy}
      title="Agregar vueltas sueltas al resumen"
      size="lg"
      footer={
        <>
          <span className="mr-auto self-center text-sm">
            {selected.size === 0 ? (
              <span className="text-[var(--color-muted)]">Ninguna elegida</span>
            ) : (
              <>
                <span className="font-medium">{selected.size}</span>
                <span className="text-[var(--color-muted)]"> elegida{selected.size === 1 ? "" : "s"} · </span>
                <span className="font-semibold tabular-nums text-[var(--color-accent)]">{fmtCurrency(selectedTotal)}</span>
              </>
            )}
          </span>
          <ModalCloseButton className="min-h-[32px] rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm">
            Cancelar
          </ModalCloseButton>
          <button
            type="button"
            onClick={handleAdd}
            disabled={selected.size === 0 || busy}
            className="min-h-[32px] rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-50"
          >
            {busy ? "Agregando..." : `Agregar${selected.size > 0 ? ` (${selected.size})` : ""}`}
          </button>
        </>
      }
    >
      {loading ? (
        <div className="py-8 text-center text-sm text-[var(--color-muted)]">Buscando vueltas sueltas...</div>
      ) : trips.length === 0 ? (
        <div className="rounded-md border border-dashed border-[var(--color-border)] py-8 text-center text-sm text-[var(--color-muted)]">
          {carrierName} no tiene vueltas pendientes sin resumen asignado.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-2">
            <span className="text-sm text-[var(--color-muted)]">
              {trips.length} vuelta{trips.length === 1 ? "" : "s"} pendiente{trips.length === 1 ? "" : "s"} de{" "}
              <span className="font-medium text-[var(--color-text)]">{carrierName}</span> ·{" "}
              <span className="tabular-nums">{fmtCurrency(pendingTotal)}</span>
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={selectAll}
                className="min-h-[32px] rounded border border-[var(--color-border)] px-2 py-1 text-xs hover:bg-[var(--color-accent-soft)]"
              >
                Todas
              </button>
              <button
                type="button"
                onClick={selectNone}
                disabled={selected.size === 0}
                className="min-h-[32px] rounded border border-[var(--color-border)] px-2 py-1 text-xs hover:bg-[var(--color-accent-soft)] disabled:opacity-50"
              >
                Ninguna
              </button>
            </div>
          </div>

          <div className="max-h-[52vh] space-y-2 overflow-auto pr-1">
            {trips.map((trip) => {
              const checked = selected.has(trip.id);
              const faena = faenaById?.get(trip.faenaId);
              const subfaena = subfaenaById?.get(trip.subfaenaId);
              return (
                <label
                  key={trip.id}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors ${
                    checked
                      ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)]"
                      : "border-[var(--color-border)] hover:bg-[var(--color-surface-2)]"
                  }`}
                >
                  <input type="checkbox" checked={checked} onChange={() => toggle(trip.id)} className="sr-only" />
                  <span
                    aria-hidden
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-sm font-semibold ${
                      checked
                        ? "border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-fg)]"
                        : "border-[var(--color-border)] text-transparent"
                    }`}
                  >
                    ✓
                  </span>
                  <span className="w-16 shrink-0 text-sm font-medium tabular-nums">{fmtShortDate(trip.date) || trip.date}</span>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block truncate">
                      {trip.vehicleAlias || "—"}
                      {trip.qty > 1 && <span className="text-[var(--color-muted)]"> · {trip.qty} vueltas</span>}
                      {trip.kind === "approach" && (
                        <span className="ml-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-2)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted)]">
                          acercamiento
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-xs text-[var(--color-muted)]">
                      {faena ? faena.name : "Sin faena"}
                      {subfaena ? ` / ${subfaena.name}` : ""}
                      {trip.lugar && ` · ${titleCase(trip.lugar)}`}
                      {trip.destino && ` → ${titleCase(trip.destino)}`}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{fmtCurrency(trip.amount)}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </Modal>
  );
}
