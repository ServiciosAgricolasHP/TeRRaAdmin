import { useState } from "react";
import TextField from "../TextField";
import { useToast } from "../../contexts/ToastContext";
import { createWorkerWithDefaults } from "../../services/workersService";
import { attempt } from "../../utils/attempt";
import { newWorkerDefaults } from "../../utils/banks";
import { errorText } from "../../utils/errorText";
import { normalizeRut, validateRut } from "../../utils/rutUtils";

const btn = "min-h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--color-accent-soft)] disabled:opacity-50";

// El líder de una ficha, que lo guarda como lista.
const leaderOf = (w) => (Array.isArray(w?.groupLeader) ? w.groupLeader[0] : w?.groupLeader) || "";

// Cómo queda la forma de pago de la ficha nueva, según su RUT.
function paymentText(defaults) {
  if (defaults.bankDetails) return "Cuenta RUT";
  if (defaults.cash) return "efectivo";
  return "sin forma de pago, para completarla en Trabajadores";
}

// Crear la ficha del trabajador real cuando todavía no está en TeRRa, desde
// "Asignar RUT": nace con el RUT y el nombre, el líder del temporal y la forma
// de pago que le toca por su RUT, y de ahí sigue la unión. Si ya hay una ficha
// con ese RUT, usa esa.
export function NewWorkerForm({ tempWorker, onCreated, onCancel }) {
  const toast = useToast();
  const [rut, setRut] = useState("");
  const [name, setName] = useState(tempWorker?.name || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clean = normalizeRut(rut);
  const valid = validateRut(clean);
  const defaults = valid ? newWorkerDefaults(clean) : null;
  const leader = leaderOf(tempWorker) || defaults?.groupLeader || "";

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!valid) return setError("RUT inválido");
    if (!name.trim()) return setError("Ingresa el nombre");
    setBusy(true);
    const { value, error: err } = await attempt(() =>
      createWorkerWithDefaults({ rut: clean, name, groupLeader: leaderOf(tempWorker) }),
    );
    setBusy(false);
    if (err) return setError(errorText(err));
    if (value.existed) toast.info(`Ya había una ficha con ese RUT: ${value.worker.name}.`);
    onCreated(value.worker);
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-[var(--color-border)] p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="RUT" required autoFocus value={rut} onChange={setRut} placeholder="12345678-9" />
        <TextField label="Nombre" required value={name} onChange={setName} />
      </div>
      {defaults && (
        <p className="text-xs text-[var(--color-muted)]">
          La ficha nace con líder {leader || "—, para completarlo en Trabajadores"} y {paymentText(defaults)}.
        </p>
      )}
      {error && <p className="text-xs text-[var(--color-danger)]">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className={btn}>Volver a buscar</button>
        <button
          type="submit"
          disabled={busy}
          className="min-h-9 rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-50"
        >
          {busy ? "Creando…" : "Crear su ficha"}
        </button>
      </div>
    </form>
  );
}
