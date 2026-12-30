import { useState } from "react";
import Modal, { ModalCloseButton } from "../Modal";
import TextField from "../TextField";
import FormSection from "../FormSection";
import SegmentedField from "../SegmentedField";
import { hasChanges } from "../../utils/formChanges";
import { useCarriers } from "../../contexts/CarriersContext";
import { CARRIER_TYPES } from "../../services/carriersService";
import { attempt } from "../../utils/attempt";
import { useValuesChanged } from "../../hooks/useValuesChanged";
import { errorText } from "../../utils/errorText";

const TYPE_OPTIONS = CARRIER_TYPES.map((t) => ({ value: t.value, label: t.label }));
const BASELINE = { type: "contracted" };

// Alta rápida de un transportista desde el modal de la vuelta: alias, nombre,
// tipo, tarifa y un vehículo. El resto se edita en Transportes.
export default function QuickCreateCarrierModal({ open, onClose, onCreated }) {
  const { addCarrier } = useCarriers();
  const [alias, setAlias] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState("contracted");
  const [defaultRate, setDefaultRate] = useState("");
  const [vehicleAlias, setVehicleAlias] = useState("");
  const [plate, setPlate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (useValuesChanged([open], { onMount: true }) && open) {
    setAlias("");
    setName("");
    setType("contracted");
    setDefaultRate("");
    setVehicleAlias("");
    setPlate("");
    setError("");
  }

  const submit = async (e) => {
    e?.preventDefault?.();
    if (!alias.trim()) return setError("Alias requerido");
    if (!name.trim()) return setError("Nombre requerido");
    if (!vehicleAlias.trim()) return setError("Agrega al menos un vehículo");
    setBusy(true);
    const { error: err } = await attempt(async () => {
      const created = await addCarrier({
        alias: alias.trim(),
        name: name.trim(),
        type,
        defaultRate: type === "contracted" ? Number(defaultRate) || 0 : 0,
        vehicles: [
          {
            alias: vehicleAlias.trim(),
            plate: plate.trim() || undefined,
          },
        ],
      });
      onCreated?.(created);
    });
    if (err) setError(errorText(err, "Error al crear"));
    setBusy(false);
  };

  const isOwn = type === "own";
  const dirty = !busy && hasChanges(BASELINE, { alias, name, type, defaultRate, vehicleAlias, plate });

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      dirty={dirty}
      title="Nuevo transportista"
      size="lg"
      footer={(
        <>
          <ModalCloseButton
            disabled={busy}
            className="min-h-[32px] rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm disabled:opacity-50"
          >
            Cancelar
          </ModalCloseButton>
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="min-h-[32px] rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-50"
          >
            {busy ? "Creando..." : "Crear y usar"}
          </button>
        </>
      )}
    >
      <form onSubmit={submit} className="space-y-4">
        <FormSection title="Quién es">
          <TextField label="Alias" value={alias} onChange={setAlias} required autoFocus placeholder="ej: JC" />
          <TextField label="Nombre" value={name} onChange={setName} required placeholder="ej: Juan Cárcamo" />
          <SegmentedField
            label="Tipo"
            value={type}
            onChange={setType}
            options={TYPE_OPTIONS}
            hint={isOwn ? "Sus vueltas van en $0" : "Se le paga por vuelta"}
          />
          {!isOwn && (
            <TextField
              label="Tarifa por defecto"
              type="number"
              value={defaultRate}
              onChange={setDefaultRate}
              placeholder="ej: 25.000"
            />
          )}
        </FormSection>

        <FormSection title="Su primer vehículo">
          <TextField label="Vehículo (alias)" value={vehicleAlias} onChange={setVehicleAlias} required placeholder="ej: Camión 1" />
          <TextField label="Patente" value={plate} onChange={setPlate} placeholder="Opcional" />
        </FormSection>

        {error && (
          <div className="rounded-md border border-[var(--color-danger)] bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">
            {error}
          </div>
        )}

        <p className="rounded-md bg-[var(--color-surface-2)] px-3 py-2 text-[11px] text-[var(--color-muted)]">
          💡 Queda elegido en la vuelta apenas se crea. Para más vehículos, los datos bancarios o el resto de la ficha,
          edítalo desde Transportes.
        </p>
      </form>
    </Modal>
  );
}
