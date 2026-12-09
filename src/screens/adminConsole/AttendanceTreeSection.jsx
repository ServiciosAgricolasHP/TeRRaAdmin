import { useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { enqueueFunctionJob, waitForFunctionJob } from "../../services/functionJobsService";
import { ConsoleCard } from "./ConsoleCard";
import { attempt } from "../../utils/attempt";
import { errorText } from "../../utils/errorText";

// ============================================================
// Sección: árbol de asistencia
// ============================================================
// `attendanceCycles` es lo que la app de asistencia lee para elegir dónde pasar
// lista: el árbol de faenas y ciclos sin montos. La escribe el trigger
// `syncAttendanceCycle` con cada escritura de un ciclo, así que un ciclo que no
// se ha tocado desde que el trigger existe todavía no tiene su proyección.
// Rehacerla lee todos los ciclos y escribe solo lo que difería.

// Rehacer el árbol lee todos los ciclos, las faenas y las subfaenas.
const REBUILD_TIMEOUT_MS = 5 * 60_000;

export function AttendanceTreeSection() {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const rebuild = async () => {
    setBusy(true);
    setResult(null);
    const { value: outcome, error: err } = await attempt(async () => {
      const ref = await enqueueFunctionJob("rebuildAttendanceCycles", null, user);
      return waitForFunctionJob(ref, { timeoutMs: REBUILD_TIMEOUT_MS });
    });
    setBusy(false);
    if (err) {
      setResult({ ok: false, message: errorText(err) });
      return;
    }
    if (outcome.status === "timeout") {
      setResult({ ok: false, message: "La tarea quedó sin respuesta a los 5 minutos." });
      return;
    }
    if (outcome.status !== "done") {
      setResult({ ok: false, message: outcome.error || "La tarea terminó en error." });
      return;
    }
    setResult({ ok: true, data: outcome.result });
  };

  return (
    <ConsoleCard id="arbol-de-asistencia" title="🌳 Árbol de asistencia">
      <p className="mb-3 text-xs text-[var(--color-muted)]">
        Rehace <code>attendanceCycles</code> desde los ciclos: es lo que la app de asistencia lee
        para elegir faena y ciclo, sin precios ni totales. Se usa la primera vez, y cuando un ciclo
        quedó sin su copia.
      </p>
      <button
        onClick={rebuild}
        disabled={busy}
        className="rounded-md border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-3 py-1.5 text-sm text-[var(--color-accent)] hover:opacity-80 disabled:opacity-60"
      >
        {busy ? "Rehaciendo…" : "Rehacer el árbol"}
      </button>
      {result && (
        <div
          className={`mt-3 rounded-md border p-3 text-xs ${
            result.ok
              ? "border-[var(--color-success)] bg-[var(--color-success-soft)] text-[var(--color-success)]"
              : "border-[var(--color-danger)] bg-[var(--color-danger-soft)] text-[var(--color-danger)]"
          }`}
        >
          {result.ok
            ? `✓ ${result.data?.cycles ?? 0} ciclos revisados · ${result.data?.set ?? 0} escritos · ${result.data?.removed ?? 0} eliminados`
            : `✗ ${result.message}`}
        </div>
      )}
    </ConsoleCard>
  );
}
