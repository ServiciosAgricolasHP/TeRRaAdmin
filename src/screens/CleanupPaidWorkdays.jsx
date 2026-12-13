// Pantalla de limpieza (admin): lista las jornadas de un ciclo con `paidAt` o
// `payrollId` y permite liberarlas (payrollId, paidAt y paidBy en null), para
// las que apuntan a una nómina que ya no existe.
//
// TODO: eliminar esta pantalla, su ruta en App.jsx y su ítem en Layout.jsx al terminar la limpieza.
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { doc, serverTimestamp } from "firebase/firestore";
import { writeBatch } from "../services/readMeter";
import { db } from "../firebase";
import { workdaysService, cyclesService, workersService } from "../services";
import ConfirmDialog from "../components/ConfirmDialog";
import ScreenLoader from "../components/ScreenLoader";
import { fmtCurrency } from "../utils/format";
import { attempt } from "../utils/attempt";
import { errorText } from "../utils/errorText";

const fmtTimestamp = (ts) => {
  if (!ts) return "—";
  if (ts.toDate) return ts.toDate().toLocaleString("es-CL");
  if (typeof ts === "string") return ts;
  return String(ts);
};

export default function CleanupPaidWorkdays() {
  const [cycleId, setCycleId] = useState("");
  const [cycles, setCycles] = useState([]);
  const [payrollFilter, setPayrollFilter] = useState("");
  const [rows, setRows] = useState([]);
  const [labors, setLabors] = useState({}); // laborId → { name, type }
  const [workersByRut, setWorkersByRut] = useState({});
  const [selected, setSelected] = useState(() => new Set());
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmRelease, setConfirmRelease] = useState(false);

  const load = async () => {
    if (!cycleId.trim()) return;
    setLoading(true);
    setMessage("");
    setSelected(new Set());
    const { error: err } = await attempt(async () => {
      const [cycle, wds] = await Promise.all([
        cyclesService.getById(cycleId.trim()),
        workdaysService.list({ wheres: [["cycleId", "==", cycleId.trim()]] }),
      ]);
      const laborMap = {};
      for (const l of cycle?.labors || []) laborMap[l.id] = { name: l.name, type: l.type };
      setLabors(laborMap);

      const paid = wds.filter((w) => w.paidAt || w.payrollId);
      paid.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      setRows(paid);

      // Nombres de los trabajadores, en tandas de 30 (límite de `in` en Firestore).
      const ruts = [...new Set(paid.map((w) => w.workerRut).filter(Boolean))];
      const map = {};
      for (let i = 0; i < ruts.length; i += 30) {
        const chunk = ruts.slice(i, i + 30);
        if (chunk.length === 0) continue;
        const list = await workersService.list({
          wheres: [["__name__", "in", chunk]],
        });
        for (const w of list) map[w.id] = w;
      }
      setWorkersByRut(map);
    });
    if (err) setMessage(`Error: ${errorText(err)}`);
    setLoading(false);
  };

  useEffect(() => {
    cyclesService.list({ order: ["label", "asc"] }).then(setCycles);
  }, []);

  const loadCycle = useEffectEvent(() => load());
  useEffect(() => {
    if (cycleId) loadCycle();
  }, [cycleId]);

  const filtered = useMemo(() => {
    if (!payrollFilter.trim()) return rows;
    return rows.filter((r) => (r.payrollId || "") === payrollFilter.trim());
  }, [rows, payrollFilter]);

  const uniquePayrollIds = useMemo(() => {
    const set = new Set();
    for (const r of rows) if (r.payrollId) set.add(r.payrollId);
    return [...set];
  }, [rows]);

  const totalAmount = filtered.reduce((s, r) => s + (Number(r.amount) || 0), 0);

  const toggleOne = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    if (filtered.every((r) => selected.has(r.id))) {
      setSelected((prev) => {
        const next = new Set(prev);
        for (const r of filtered) next.delete(r.id);
        return next;
      });
    } else {
      setSelected((prev) => {
        const next = new Set(prev);
        for (const r of filtered) next.add(r.id);
        return next;
      });
    }
  };

  const releaseSelected = () => {
    if (selected.size === 0) return;
    setConfirmRelease(true);
  };

  const doReleaseSelected = async () => {
    setConfirmRelease(false);
    setBusy(true);
    setMessage("");
    const { error: err } = await attempt(async () => {
      const ids = [...selected];
      const chunkSize = 450;
      for (let i = 0; i < ids.length; i += chunkSize) {
        const batch = writeBatch(db);
        for (const id of ids.slice(i, i + chunkSize)) {
          batch.update(doc(db, "workdays", id), {
            payrollId: null,
            paidAt: null,
            paidBy: null,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      workdaysService.invalidate();
      setMessage(`✓ Liberadas ${ids.length} jornada(s).`);
      await load();
    });
    if (err) setMessage(`Error al liberar: ${errorText(err)}`);
    setBusy(false);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="mb-4">
        <h1 className="text-2xl font-semibold tracking-tight">⚠️ Limpiar jornadas pagadas</h1>
        <p className="text-sm text-[var(--color-muted)]">
          Vista temporal. Lista las jornadas de un ciclo que tienen <code>paidAt</code> o <code>payrollId</code>,
          y permite liberarlas (dejar esos campos en null). Útil cuando se borró una nómina a mano y quedaron huérfanas.
        </p>
      </div>

      <div className="mb-3 flex flex-wrap items-end gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Ciclo</label>
          <select
            value={cycleId}
            onChange={(e) => setCycleId(e.target.value)}
            className="w-72 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs"
          >
            <option value="">Elige un ciclo…</option>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label || c.id} {c.status === "closed" ? "(cerrado)" : "(abierto)"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">filtrar por payrollId (opcional)</label>
          <select
            value={payrollFilter}
            onChange={(e) => setPayrollFilter(e.target.value)}
            className="w-72 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 font-mono text-xs"
          >
            <option value="">Todos ({rows.length})</option>
            {uniquePayrollIds.map((pid) => (
              <option key={pid} value={pid}>{pid}</option>
            ))}
          </select>
        </div>
        <button
          onClick={load}
          disabled={loading || !cycleId.trim()}
          className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--color-accent-soft)] disabled:opacity-50"
        >
          {loading ? "Cargando..." : "🔄 Recargar"}
        </button>
        <div className="ml-auto flex items-center gap-3 text-xs">
          <span><span className="text-[var(--color-muted)]">Visibles:</span> <b>{filtered.length}</b></span>
          <span><span className="text-[var(--color-muted)]">Seleccionados:</span> <b>{selected.size}</b></span>
          <span><span className="text-[var(--color-muted)]">Total $:</span> <b>{fmtCurrency(totalAmount)}</b></span>
        </div>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-2">
        <button
          onClick={releaseSelected}
          disabled={busy || selected.size === 0}
          className="rounded-md border border-[var(--color-danger)] bg-[var(--color-danger-soft)] px-3 py-1.5 text-sm font-medium text-[var(--color-danger)] hover:bg-[var(--color-danger)] hover:text-white disabled:opacity-50"
        >
          {busy ? "Procesando..." : `🔓 Liberar ${selected.size} seleccionado(s)`}
        </button>
        <button
          onClick={() => setSelected(new Set(filtered.map((r) => r.id)))}
          disabled={filtered.length === 0}
          className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--color-accent-soft)] disabled:opacity-50"
        >
          Marcar todos visibles
        </button>
        <button
          onClick={() => setSelected(new Set())}
          disabled={selected.size === 0}
          className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--color-accent-soft)] disabled:opacity-50"
        >
          Desmarcar todos
        </button>
        {message && (
          <span className="ml-auto text-sm">
            {message}
          </span>
        )}
      </div>

      <div className="list-fill overflow-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
        {loading ? (
          <ScreenLoader />
        ) : filtered.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-sm text-[var(--color-muted)]">
            {rows.length === 0 ? "Sin jornadas pagadas en este ciclo." : "Sin coincidencias con el filtro."}
          </div>
        ) : (
          <table className="w-full min-w-[860px] text-sm">
            <thead className="sticky top-0 bg-[var(--color-surface-2)] text-left text-xs">
              <tr>
                <th className="px-2 py-1.5">
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && filtered.every((r) => selected.has(r.id))}
                    onChange={toggleAllVisible}
                  />
                </th>
                <th className="px-2 py-1.5">Fecha</th>
                <th className="px-2 py-1.5">Trabajador</th>
                <th className="px-2 py-1.5">RUT</th>
                <th className="px-2 py-1.5">Labor</th>
                <th className="px-2 py-1.5 text-right">Cant.</th>
                <th className="px-2 py-1.5 text-right">$</th>
                <th className="px-2 py-1.5">payrollId</th>
                <th className="px-2 py-1.5">paidAt</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const w = workersByRut[r.workerRut];
                const labor = labors[r.laborId];
                return (
                  <tr key={r.id} className="border-t border-[var(--color-border)]">
                    <td className="px-2 py-1">
                      <input
                        type="checkbox"
                        checked={selected.has(r.id)}
                        onChange={() => toggleOne(r.id)}
                      />
                    </td>
                    <td className="px-2 py-1 font-mono text-xs">{r.date}</td>
                    <td className="px-2 py-1">{w?.name || "—"}</td>
                    <td className="px-2 py-1 font-mono text-xs">{w?.rut || r.workerRut}</td>
                    <td className="px-2 py-1 text-xs">
                      {labor?.name || r.laborId}
                      {labor?.type && <span className="text-[var(--color-muted)]"> · {labor.type}</span>}
                    </td>
                    <td className="px-2 py-1 text-right tabular-nums">{Number(r.qty) || 0}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{fmtCurrency(r.amount)}</td>
                    <td className="px-2 py-1 font-mono text-[10px]">{r.payrollId || "—"}</td>
                    <td className="px-2 py-1 text-[10px]">{fmtTimestamp(r.paidAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <ConfirmDialog
        open={confirmRelease}
        title="Liberar jornadas"
        message={`Liberar (poner payrollId/paidAt en null) ${selected.size} jornada(s)? No se puede deshacer fácilmente.`}
        confirmLabel="Liberar"
        danger
        onConfirm={doReleaseSelected}
        onCancel={() => setConfirmRelease(false)}
      />
    </div>
  );
}
