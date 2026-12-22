import { useState } from "react";
import Modal, { ModalCloseButton } from "../../../components/Modal";
import { createHiring, updateHiring } from "../../../services/hiringsService";
import { attempt } from "../../../utils/attempt";
import { localIsoDate } from "../../../utils/dates";
import { errorText } from "../../../utils/errorText";
import { hasChanges } from "../../../utils/formChanges";
import { principalGaps } from "../../../utils/hiringDataSheet";
import { hiringDraft, hiringError, hiringPatch, withPrincipal } from "../../../utils/hirings";

const inputCls =
  "w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]";
const labelCls = "mb-1 block text-sm text-[var(--color-muted)]";

const draftOf = (hiring) => ({
  employerId: hiring.employerId || "",
  principalId: hiring.principalId || "",
  signDate: hiring.signDate || "",
  startDate: hiring.startDate || "",
  endDate: hiring.endDate || "",
  jobTitle: hiring.jobTitle || "",
  workType: hiring.workType || "",
  expectedCount: String(hiring.expectedCount ?? ""),
  notes: hiring.notes || "",
});

// Las empresas que se ofrecen: las habilitadas y la que ya tiene la
// contratación, aunque esté desactivada.
const choicesOf = (list, currentId) => list.filter((x) => x.enabled !== false || x.id === currentId);

// Crear o corregir una contratación: nuestra empresa, la contraparte, las
// fechas del contrato, la labor, el tipo de trabajo y cuántas personas se
// esperan. Una nueva parte de la última, y al elegir la contraparte toma la
// empresa, la labor y el tipo de trabajo de su última contratación.
export default function HiringFormModal({ hiring = null, hirings, employers, principals, onClose, onSaved }) {
  const [initial] = useState(() => (hiring ? draftOf(hiring) : hiringDraft(hirings, localIsoDate())));
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const set = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }));
  const choosePrincipal = (e) => {
    const id = e.target.value;
    setDraft((d) => (hiring ? { ...d, principalId: id } : withPrincipal(d, hirings, id)));
  };
  const principal = principals.find((p) => p.id === draft.principalId) || null;
  const gaps = principal ? principalGaps(principal) : [];

  const save = async (e) => {
    e.preventDefault();
    const problem = hiringError(draft);
    if (problem) return setError(problem);
    setError("");
    setBusy(true);
    const data = hiringPatch(draft);
    const { value, error: err } = await attempt(() => (hiring ? updateHiring(hiring.id, data) : createHiring(data)));
    setBusy(false);
    if (err) return setError(errorText(err, "No se pudo guardar la contratación."));
    onSaved(value);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={hiring ? "Corregir contratación" : "Nueva contratación"}
      size="lg"
      busy={busy}
      dirty={!busy && hasChanges(initial, draft)}
      footer={
        <>
          {error && <p className="w-full self-center text-sm text-[var(--color-danger)] sm:mr-auto sm:w-auto">{error}</p>}
          <ModalCloseButton className="min-h-9 rounded-md border border-[var(--color-border)] px-4 py-2 text-sm hover:bg-[var(--color-surface-2)]">Cancelar</ModalCloseButton>
          <button
            type="submit"
            form="hiring-form"
            disabled={busy}
            className="min-h-9 rounded-md bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-[var(--color-accent-fg)] disabled:opacity-60"
          >
            {busy ? "Guardando…" : hiring ? "Guardar" : "Crear"}
          </button>
        </>
      }
    >
      <form id="hiring-form" onSubmit={save} className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={labelCls}>Nuestra empresa (la que contrata)</span>
          <select value={draft.employerId} onChange={set("employerId")} className={inputCls}>
            <option value="">Elige…</option>
            {choicesOf(employers, draft.employerId).map((x) => (
              <option key={x.id} value={x.id}>{x.name}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={labelCls}>Contraparte (la empresa del contrato)</span>
          <select value={draft.principalId} onChange={choosePrincipal} className={inputCls}>
            <option value="">Elige…</option>
            {choicesOf(principals, draft.principalId).map((x) => (
              <option key={x.id} value={x.id}>{x.name}</option>
            ))}
          </select>
        </label>
        {gaps.length > 0 && (
          <p className="rounded-md border border-[var(--color-warning)] bg-[var(--color-warning-soft)] px-3 py-2 text-sm sm:col-span-2">
            A {principal?.name} le falta {gaps.join(", ")}, que van en el contrato. Complétalo en 📄 Contratos → ⚙ Mandantes.
          </p>
        )}
        <label className="block">
          <span className={labelCls}>Fecha de firma</span>
          <input type="date" value={draft.signDate} onChange={set("signDate")} className={inputCls} />
        </label>
        <label className="block">
          <span className={labelCls}>Fecha de entrada (inicio del trabajo)</span>
          <input type="date" value={draft.startDate} onChange={set("startDate")} className={inputCls} />
        </label>
        <label className="block">
          <span className={labelCls}>Fecha de término</span>
          <input type="date" value={draft.endDate} onChange={set("endDate")} className={inputCls} />
          <span className="mt-1 block text-xs text-[var(--color-muted)]">Vacía: sin término.</span>
        </label>
        <label className="block">
          <span className={labelCls}>Personas esperadas</span>
          <input
            inputMode="numeric"
            value={draft.expectedCount}
            onChange={(e) => setDraft((d) => ({ ...d, expectedCount: e.target.value.replace(/\D/g, "").slice(0, 4) }))}
            placeholder="20"
            className={inputCls}
          />
          <span className="mt-1 block text-xs text-[var(--color-muted)]">Más o menos: decide los cupos de los links.</span>
        </label>
        <label className="block sm:col-span-2">
          <span className={labelCls}>Labor (como va en el contrato)</span>
          <input value={draft.jobTitle} onChange={set("jobTitle")} placeholder="Cosechero de cerezas" maxLength={120} className={inputCls} />
        </label>
        <label className="block sm:col-span-2">
          <span className={labelCls}>Tipo de trabajo</span>
          <input value={draft.workType} onChange={set("workType")} maxLength={120} className={inputCls} />
        </label>
        <label className="block sm:col-span-2">
          <span className={labelCls}>Notas</span>
          <textarea value={draft.notes} onChange={set("notes")} rows={2} className={inputCls} />
        </label>
        {hiring && <p className="text-xs text-[var(--color-muted)] sm:col-span-2">Los contratos que ya se crearon desde esta contratación no cambian.</p>}
      </form>
    </Modal>
  );
}
