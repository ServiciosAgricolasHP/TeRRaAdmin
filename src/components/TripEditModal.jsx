import { useMemo, useState } from "react";
import Modal, { ModalCloseButton } from "./Modal";
import { hasChanges } from "../utils/formChanges";
import TextField from "./TextField";
import Select from "./Select";
import FormSection from "./FormSection";
import SegmentedField from "./SegmentedField";
import { TRIP_KINDS } from "../services/transportsService";
import { fmtCurrency, fmtShortDate } from "../utils/format";
import { formatDayLabel } from "../utils/dates";
import CarrierCombobox from "./tripEditModal/CarrierCombobox";
import QuickCreateCarrierModal from "./tripEditModal/QuickCreateCarrierModal";
import TripAmountCard from "./tripEditModal/TripAmountCard";
import { RouteChips, SuggestionHint } from "./tripEditModal/SuggestionHint";
import { loadRecents, pushRecent } from "./tripEditModal/recentCarriers";
import { tripSuggestions } from "../utils/tripSuggestions";
import { attempt } from "../utils/attempt";
import { useValuesChanged } from "../hooks/useValuesChanged";
import { errorText } from "../utils/errorText";

const NONE = [];

// Alta y edición de una vuelta: transportista, vehículo, fecha, tipo, labor,
// lugar, destino, personas, vueltas y tarifa. La usan la grilla del ciclo y
// Transportes; `onSave` recibe el formulario y la escribe quien abrió el modal.
//
// `recentTrips` son las vueltas que ya tiene la misma subfaena. Con ellas, una
// vuelta nueva llega con el último recorrido y la última tarifa de ese
// transportista puestos, marcados como sugerencia: el recorrido de una
// subfaena es casi siempre el mismo. Al editar una vuelta mandan sus valores y
// no se sugiere nada.
export function TripEditModal({ open, onClose, trip, carriers, days, defaultDate, cycleId, labors = NONE, recentTrips = NONE, onSave }) {
  const [carrierId, setCarrierId] = useState("");
  const [vehicleAlias, setVehicleAlias] = useState("");
  const [date, setDate] = useState(defaultDate || "");
  const [kind, setKind] = useState("regular");
  // A qué labor del ciclo se imputa el viaje. Opcional — solo tiene sentido
  // elegirlo cuando el ciclo tiene más de una labor simultánea; con una sola
  // no hay ambigüedad y el viaje sigue aplicando al ciclo completo.
  const [laborId, setLaborId] = useState("");
  const [qty, setQty] = useState(1);
  const [rate, setRate] = useState(0);
  const [lugar, setLugar] = useState("");
  const [destino, setDestino] = useState("");
  const [personCount, setPersonCount] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [creatingCarrier, setCreatingCarrier] = useState(false);
  const [recentIds, setRecentIds] = useState([]);
  // De qué vuelta salieron el recorrido y la tarifa que están puestos. Se
  // borran apenas se escribe en el campo: desde ahí manda lo que se escribió.
  const [routeFrom, setRouteFrom] = useState(null);
  const [rateFrom, setRateFrom] = useState(null);
  // Los valores con que se abrió el formulario, para saber si hay cambios sin
  // guardar. Las sugerencias entran acá: puestas solas, no son un cambio.
  const [baseline, setBaseline] = useState(null);

  const carrier = carriers.find((c) => c.id === carrierId);
  const isOwn = carrier?.type === "own";
  const suggestions = useMemo(
    () => tripSuggestions(trip ? NONE : recentTrips, { carrierId }),
    [trip, recentTrips, carrierId],
  );

  if (useValuesChanged([open, cycleId], { onMount: true }) && open) setRecentIds(loadRecents(cycleId));

  if (useValuesChanged([open, trip, defaultDate], { onMount: true }) && open) {
    if (trip) {
      setCarrierId(trip.carrierId || "");
      setVehicleAlias(trip.vehicleAlias || "");
      setDate(trip.date || defaultDate || "");
      setKind(trip.kind || "regular");
      setLaborId(trip.laborId || "");
      setQty(trip.qty || 1);
      setRate(trip.rate || 0);
      setLugar(trip.lugar || "");
      setDestino(trip.destino || "");
      setPersonCount(trip.personCount ?? "");
      setNotes(trip.notes || "");
      setRouteFrom(null);
      setRateFrom(null);
      setBaseline({
        carrierId: trip.carrierId,
        vehicleAlias: trip.vehicleAlias,
        date: trip.date || defaultDate,
        kind: trip.kind || "regular",
        laborId: trip.laborId,
        qty: trip.qty || 1,
        rate: trip.rate || 0,
        lugar: trip.lugar,
        destino: trip.destino,
        personCount: trip.personCount,
        notes: trip.notes,
      });
    } else {
      // Vuelta nueva: el último recorrido de la subfaena viene puesto.
      const route = suggestions.routes[0] || null;
      setCarrierId("");
      setVehicleAlias("");
      setDate(defaultDate || "");
      setKind("regular");
      setLaborId("");
      setQty(1);
      setRate(0);
      setLugar(route?.lugar || "");
      setDestino(route?.destino || "");
      setPersonCount("");
      setNotes("");
      setRouteFrom(route);
      setRateFrom(null);
      setBaseline({
        date: defaultDate,
        kind: "regular",
        qty: 1,
        rate: 0,
        lugar: route?.lugar || "",
        destino: route?.destino || "",
      });
    }
    setError("");
  }

  // Al cambiar de transportista: con un solo vehículo, lo elige; con varios,
  // elige el primero solo si no había vehículo elegido; sin vehículos, limpia
  // el campo. `created` es el transportista recién creado, que todavía no está
  // en `carriers`.
  const handleCarrierChange = (nextId, created = null) => {
    setCarrierId(nextId);
    const c = created || carriers.find((x) => x.id === nextId);
    const vehicles = c?.vehicles || [];
    if (vehicles.length > 0 && (vehicles.length === 1 || !vehicleAlias)) {
      setVehicleAlias(vehicles[0].alias);
    } else if (vehicles.length === 0) {
      setVehicleAlias("");
    }
  };

  // La tarifa de una vuelta nueva sale de la última vuelta del transportista
  // en esta subfaena y, sin ninguna, de su tarifa por defecto. Un propio va en
  // $0.
  if (useValuesChanged([carrierId, open, trip, isOwn, carrier], { onMount: true }) && open && !trip) {
    if (isOwn) {
      setRate(0);
      setRateFrom(null);
    } else if (suggestions.rate) {
      setRate(suggestions.rate.rate);
      setRateFrom({ kind: "trip", date: suggestions.rate.date });
    } else if (carrier?.defaultRate) {
      setRate(carrier.defaultRate);
      setRateFrom({ kind: "default" });
    } else {
      setRateFrom(null);
    }
  }

  const applyRoute = (route) => {
    setLugar(route.lugar || "");
    setDestino(route.destino || "");
    setRouteFrom(route);
  };

  const handleLugarChange = (value) => {
    setLugar(value);
    setRouteFrom(null);
  };

  const handleDestinoChange = (value) => {
    setDestino(value);
    setRouteFrom(null);
  };

  const clearRoute = () => {
    setLugar("");
    setDestino("");
    setRouteFrom(null);
  };

  const handleRateChange = (value) => {
    setRate(value);
    setRateFrom(null);
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    if (!carrierId) return setError("Selecciona transportista");
    if (!vehicleAlias) return setError("Selecciona vehículo");
    if (!date) return setError("Selecciona fecha");
    setSaving(true);
    const { error: err } = await attempt(async () => {
      await onSave({
        carrierId,
        vehicleAlias,
        date,
        kind,
        laborId: laborId || null,
        qty: Number(qty) || 1,
        rate: isOwn ? 0 : Number(rate) || 0,
        lugar,
        destino,
        personCount,
        notes,
      });
      pushRecent(cycleId, carrierId);
    });
    if (err) setError(errorText(err, "Error al guardar"));
    setSaving(false);
  };

  const vehicleOptions = (carrier?.vehicles || []).map((v) => ({ value: v.alias, label: v.alias }));
  const dayOptions = (days || []).map((d) => ({ value: d, label: formatDayLabel(d) }));
  const kindOptions = TRIP_KINDS.map((k) => ({ value: k.value, label: k.label }));
  const laborOptions = labors.map((l) => ({ value: l.id, label: l.name }));
  const amount = (Number(qty) || 0) * (isOwn ? 0 : Number(rate) || 0);
  const currentRoute = { lugar, destino };
  const dirty =
    !saving &&
    hasChanges(baseline, { carrierId, vehicleAlias, date, kind, laborId, qty, rate, lugar, destino, personCount, notes });

  return (
    <Modal
      section="Editar vuelta"
      open={open}
      onClose={onClose}
      busy={saving}
      dirty={dirty}
      title={trip ? "Editar vuelta" : "Agregar vuelta"}
      size="lg"
      footer={
        <>
          <ModalCloseButton className="min-h-[32px] rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm">
            Cancelar
          </ModalCloseButton>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="min-h-[32px] rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-50"
          >
            {saving ? "Guardando..." : trip ? "Guardar" : "Agregar vuelta"}
          </button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormSection title="Transportista y vehículo">
          <CarrierCombobox
            value={carrierId}
            onChange={handleCarrierChange}
            carriers={carriers}
            recentIds={recentIds}
            onCreateNew={() => setCreatingCarrier(true)}
            autoFocus={!trip}
          />
          <div>
            <Select
              label="Vehículo"
              value={vehicleAlias}
              onChange={setVehicleAlias}
              options={vehicleOptions}
              required
              placeholder={carrier ? "Selecciona..." : "Elige transportista primero"}
            />
            {isOwn && (
              <p className="mt-1 text-[11px] text-[var(--color-muted)]">
                Transportista propio: la vuelta va en $0.
              </p>
            )}
          </div>
        </FormSection>

        <FormSection title="Cuándo y dónde" columns={3}>
          {dayOptions.length > 0 ? (
            <Select label="Fecha" value={date} onChange={setDate} options={dayOptions} required />
          ) : (
            <TextField label="Fecha" type="date" value={date} onChange={setDate} required />
          )}
          <SegmentedField label="Tipo" value={kind} onChange={setKind} options={kindOptions} />
          {labors.length > 1 && (
            <Select
              label="Labor (opcional)"
              value={laborId}
              onChange={setLaborId}
              options={laborOptions}
              placeholder="Todo el ciclo"
            />
          )}
          <TextField label="N° personas" type="number" value={personCount} onChange={setPersonCount} />
          <div className="space-y-2 sm:col-span-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
              <TextField
                label="Lugar (origen)"
                value={lugar}
                onChange={handleLugarChange}
                placeholder="ej: C.ALTO/PURRANQUE"
              />
              <span aria-hidden className="hidden pb-2 text-center text-[var(--color-muted)] sm:block">
                →
              </span>
              <TextField label="Destino" value={destino} onChange={handleDestinoChange} placeholder="ej: FRESIA" />
            </div>
            {routeFrom && (
              <SuggestionHint onClear={clearRoute}>
                Sugerido de la vuelta del {fmtShortDate(routeFrom.date) || routeFrom.date}
              </SuggestionHint>
            )}
            <RouteChips routes={suggestions.routes} current={currentRoute} onPick={applyRoute} />
          </div>
        </FormSection>

        <FormSection title="Cuánto se le paga">
          <TextField label="Cantidad de vueltas" type="number" value={qty} onChange={setQty} />
          <div>
            <TextField
              label="Tarifa por vuelta"
              type="number"
              value={isOwn ? 0 : rate}
              onChange={(v) => !isOwn && handleRateChange(v)}
              placeholder={isOwn ? "Propio: $0" : "ej: 25.000"}
            />
            {!isOwn && rateFrom && (
              <SuggestionHint onClear={() => handleRateChange(0)}>
                {rateFrom.kind === "trip"
                  ? `Lo que se le pagó el ${fmtShortDate(rateFrom.date) || rateFrom.date}`
                  : `Su tarifa por defecto, ${fmtCurrency(carrier?.defaultRate)}`}
              </SuggestionHint>
            )}
          </div>
          <div className="sm:col-span-2">
            <TripAmountCard qty={qty} rate={rate} amount={amount} isOwn={isOwn} />
          </div>
          <div className="sm:col-span-2">
            <TextField label="Notas" value={notes} onChange={setNotes} placeholder="Opcional" />
          </div>
        </FormSection>

        {error && (
          <div className="rounded-md border border-[var(--color-danger)] bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">
            {error}
          </div>
        )}
      </form>

      <QuickCreateCarrierModal
        open={creatingCarrier}
        onClose={() => setCreatingCarrier(false)}
        onCreated={(created) => {
          setCreatingCarrier(false);
          if (!created?.id) return;
          handleCarrierChange(created.id, created);
        }}
      />
    </Modal>
  );
}
