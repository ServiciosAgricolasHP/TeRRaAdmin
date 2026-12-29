import { useState } from "react";
import { listCycles } from "../../services/jobLists";
import { createTempWorker, listWorkers } from "../../services/workersService";
import { useToast } from "../../contexts/ToastContext";
import ConfirmDialog from "../../components/ConfirmDialog";
import { fmtNumber } from "../../utils/format";
import { ConsoleCard } from "./ConsoleCard";
import { attempt } from "../../utils/attempt";
import { errorText } from "../../utils/errorText";
import { tempWorkersMissingFicha } from "../../utils/workerRut";

// Crea la ficha de los temporales que nombran los ciclos y todavía no la
// tienen, con el nombre y el líder de su entrada de la labor. No toca las
// jornadas ni las labores, así que se puede volver a correr.
export function TempWorkerFichasSection() {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [candidates, setCandidates] = useState(null); // [{ rut, name, groupLeader }]
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState(null);
  const [confirmApply, setConfirmApply] = useState(false);

  const preview = async () => {
    setLoading(true);
    setResult(null);
    setCandidates(null);
    const { error: err } = await attempt(async () => {
      const [cycles, workers] = await Promise.all([listCycles(), listWorkers()]);
      setCandidates(tempWorkersMissingFicha(cycles, workers));
    });
    if (err) toast.error("Error al leer los ciclos: " + errorText(err));
    setLoading(false);
  };

  const doApply = async () => {
    setRunning(true);
    setProgress({ done: 0, total: candidates.length });
    let created = 0;
    const errors = [];
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const { error: err } = await attempt(() =>
        createTempWorker({ id: c.rut, name: c.name, groupLeader: c.groupLeader }),
      );
      if (err) errors.push({ id: c.rut, error: errorText(err) });
      else created++;
      setProgress({ done: i + 1, total: candidates.length });
    }
    setResult({ created, errors });
    setCandidates(null);
    setRunning(false);
  };

  return (
    <ConsoleCard
      id="fichas-de-los-temporales"
      title="Fichas de los temporales"
      description={
        <>
          Crea la ficha de los trabajadores temporales que figuran en las labores de un ciclo y todavía no la tienen,
          con el nombre y el líder de su entrada. Después aparecen en Trabajadores bajo <code>⏳ Esperando RUT</code>.
        </>
      }
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={preview}
            disabled={loading || running}
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--color-accent-soft)] disabled:opacity-50"
          >
            {loading ? "Buscando…" : "🔎 Vista previa"}
          </button>
          <button
            type="button"
            onClick={() => setConfirmApply(true)}
            disabled={running || !candidates || candidates.length === 0}
            className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-50"
          >
            {running
              ? `Creando… ${progress.done}/${progress.total}`
              : `✔ Crear ${candidates?.length || ""} ficha${candidates?.length === 1 ? "" : "s"}`}
          </button>
        </div>
      }
    >
      {candidates !== null && !loading && (
        <p className="mb-3 text-xs text-[var(--color-muted)]">
          Temporales sin ficha:{" "}
          <span
            className={`font-semibold tabular-nums ${candidates.length > 0 ? "text-[var(--color-accent)]" : "text-[var(--color-muted)]"}`}
          >
            {fmtNumber(candidates.length)}
          </span>
        </p>
      )}

      {candidates && candidates.length > 0 && (
        <div className="overflow-hidden rounded-md border border-[var(--color-border)]">
          <table className="w-full text-xs">
            <thead className="bg-[var(--color-surface-2)] text-left text-[var(--color-muted)]">
              <tr>
                <th className="px-3 py-1.5">Id temporal</th>
                <th className="px-3 py-1.5">Nombre</th>
                <th className="px-3 py-1.5">Líder</th>
              </tr>
            </thead>
            <tbody>
              {candidates.slice(0, 10).map((c) => (
                <tr key={c.rut} className="border-t border-[var(--color-border)]">
                  <td className="px-3 py-1 font-mono text-[10px]">{c.rut}</td>
                  <td className="px-3 py-1">{c.name || "—"}</td>
                  <td className="px-3 py-1">{c.groupLeader || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {candidates.length > 10 && (
            <div className="border-t border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-center text-xs text-[var(--color-muted)]">
              … y {fmtNumber(candidates.length - 10)} más (muestra acotada a 10)
            </div>
          )}
        </div>
      )}

      {result && (
        <div className="mt-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] p-3 text-sm">
          <div>
            ✔ Fichas creadas:{" "}
            <span className="font-semibold tabular-nums text-[var(--color-success)]">{result.created}</span>
          </div>
          {result.errors.length > 0 && (
            <>
              <div className="mt-1 text-[var(--color-danger)]">✖ Errores: {result.errors.length}</div>
              <ul className="mt-1 max-h-40 overflow-y-auto text-xs text-[var(--color-muted)]">
                {result.errors.map((e) => (
                  <li key={e.id}>
                    <span className="font-mono">{e.id}</span>: {e.error}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmApply}
        title="Crear las fichas de los temporales"
        message={`¿Crear ${candidates?.length || 0} ficha(s) de trabajador temporal?\n\nSolo crea las que faltan: no toca las jornadas ni las labores, y se puede volver a correr.`}
        confirmLabel="Crear"
        onCancel={() => setConfirmApply(false)}
        onConfirm={() => {
          setConfirmApply(false);
          doApply();
        }}
      />
    </ConsoleCard>
  );
}
