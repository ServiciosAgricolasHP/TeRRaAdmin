import { useState } from "react";
import ConfirmDialog from "../../../../components/ConfirmDialog";
import { useToast } from "../../../../contexts/ToastContext";
import { formatRutForDisplay } from "../../../../utils/rutUtils";
import { ADULT_AGE, FORM_STATUSES, formAgeOn, formCounts, minorForms, minorsMessage } from "../../../../utils/hirings";
import { millisOf } from "../../../../utils/syncedList";
import { workerByRutResolver } from "../../../../utils/workerRut";
import StatusChip from "../StatusChip";
import FormReviewModal from "./FormReviewModal";
import { useApplyForms } from "./useApplyForms";

const dayOf = (ts) => {
  const ms = millisOf(ts);
  return ms ? new Date(ms).toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit" }) : "";
};

const FILTERS = [
  ["pending", "Por revisar"],
  ["applied", "Aplicadas"],
  ["rejected", "Rechazadas"],
  ["all", "Todas"],
];

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Lo que hace el plan con las fichas de trabajador, con el verbo en singular
// o plural y sin nombrar lo que no ocurre: "Se crea 1 ficha de trabajador y
// se ponen al día 2, con 3 contratos."
function planSummary(created, updated, contracts) {
  const parts = [];
  if (created) parts.push(`se ${created === 1 ? "crea" : "crean"} ${plural(created, "ficha")} de trabajador`);
  if (updated) {
    const what = created ? `${updated}` : `${plural(updated, "ficha")} de trabajador`;
    parts.push(`se ${updated === 1 ? "pone" : "ponen"} al día ${what}`);
  }
  const text = parts.join(" y ");
  const withContracts = contracts ? `, con ${plural(contracts, "contrato")}` : ", sin contrato";
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}${withContracts}.`;
}

// El resumen del plan antes de aplicar varias fichas.
function planMessage(plan) {
  const created = plan.items.filter((i) => i.newWorker).length;
  const updated = plan.items.length - created;
  const contracts = plan.items.filter((i) => i.employment).length;
  const lines = plan.items.length ? [planSummary(created, updated, contracts)] : [];
  const noContract = plan.items.filter((i) => i.employmentSkip);
  if (noContract.length) lines.push(`Sin contrato (se cruza con otro período): ${noContract.length}. Revísalos en su ficha.`);
  if (plan.skipped.length) lines.push(`Quedan sin aplicar ${plan.skipped.length}: dos fichas traen el mismo RUT. Ábrelas de a una.`);
  lines.push("En una ficha que ya existe se reemplaza lo distinto, salvo el nombre, y nada se borra.");
  return lines.join("\n\n");
}

// Las fichas que llegaron a la contratación: quién, por qué link, si ya tiene
// ficha en TeRRa, su estado y su edad el día de la entrada, con un aviso si
// hay menores de edad en la lista. Una se abre para revisarla y aplicarla; las
// pendientes se eligen para aplicarlas de una vez.
export default function HiringForms({ hiring, forms, links, workers, employments, employerName, principalName, refreshing, onRefresh, onChanged }) {
  const toast = useToast();
  const counts = formCounts(forms);
  const [filter, setFilter] = useState(counts.pending ? "pending" : "all");
  const [selected, setSelected] = useState(() => new Set());
  const [reviewId, setReviewId] = useState(null);
  const bulk = useApplyForms({
    hiring,
    onApplied: (n) => {
      toast.success(`${n} ficha${n === 1 ? "" : "s"} aplicada${n === 1 ? "" : "s"}`);
      setSelected(new Set());
      onChanged();
    },
  });

  const workerOf = workerByRutResolver(workers);
  const supervisorOf = Object.fromEntries(links.map((l) => [l.id, l.supervisorName]));
  const rows = forms.filter((f) => filter === "all" || f.status === filter);
  const pendingRows = rows.filter((f) => f.status === "pending");
  const minors = minorForms(rows, hiring.startDate);
  const picked = pendingRows.filter((f) => selected.has(f.id));
  const allPicked = pendingRows.length > 0 && picked.length === pendingRows.length;
  const reviewing = forms.find((f) => f.id === reviewId) || null;

  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () => setSelected(allPicked ? new Set() : new Set(pendingRows.map((f) => f.id)));

  const tag = (f) => {
    const s = FORM_STATUSES[f.status] || FORM_STATUSES.pending;
    return <StatusChip tone={s.tone}>{s.label}</StatusChip>;
  };
  const minorTag = (f) => {
    const age = formAgeOn(f, hiring.startDate);
    return age !== null && age < ADULT_AGE ? <StatusChip tone="warning">⚠ Menor · {age} años</StatusChip> : null;
  };
  const ageCell = (f) => {
    const age = formAgeOn(f, hiring.startDate);
    return minorTag(f) || (age === null ? "—" : age);
  };
  const known = (f) => (f.status === "pending" ? (workerOf(f.rut) ? "Ya tiene ficha" : "Nueva") : "");

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1 font-semibold">
          Fichas de ingreso ({forms.length})
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Traer las fichas que llegaron"
            title="Traer las fichas que llegaron recién."
            className="min-h-8 min-w-8 rounded-md font-normal hover:bg-[var(--color-accent-soft)] disabled:opacity-40"
          >
            <span className={refreshing ? "inline-block animate-spin" : "inline-block"}>↻</span>
          </button>
        </h3>
        {forms.length > 0 && (
          <div className="inline-flex overflow-hidden rounded-md border border-[var(--color-border)] text-xs">
            {FILTERS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                className={`min-h-8 px-2.5 py-1 ${filter === value ? "bg-[var(--color-accent)] text-[var(--color-accent-fg)]" : "bg-[var(--color-surface)] hover:bg-[var(--color-accent-soft)]"}`}
              >
                {label} ({value === "all" ? forms.length : counts[value]})
              </button>
            ))}
          </div>
        )}
      </div>

      {picked.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-3 py-2 text-sm">
          <span className="font-medium">{picked.length} elegida{picked.length === 1 ? "" : "s"}</span>
          <button
            type="button"
            onClick={() => bulk.prepare(picked)}
            disabled={bulk.busy}
            className="min-h-8 rounded-md bg-[var(--color-accent)] px-3 py-1 text-sm font-medium text-[var(--color-accent-fg)] disabled:opacity-60"
          >
            {bulk.busy && !bulk.plan ? "Revisando…" : `Aplicar a las fichas (${picked.length})`}
          </button>
          <button type="button" onClick={() => setSelected(new Set())} className="ml-auto text-xs underline">
            Quitar selección
          </button>
        </div>
      )}
      {bulk.error && <p className="text-sm text-[var(--color-danger)]">{bulk.error}</p>}
      {minors.length > 0 && (
        <p className="rounded-md border border-[var(--color-warning)] bg-[var(--color-warning-soft)] px-3 py-2 text-sm text-[var(--color-warning)]">
          ⚠ {minorsMessage(minors.length, hiring.startDate)}
        </p>
      )}

      {forms.length === 0 ? (
        <p className="rounded-md border border-dashed border-[var(--color-border)] px-3 py-4 text-center text-sm text-[var(--color-muted)]">
          Todavía no llega ninguna ficha. Aparecen aquí apenas alguien la envía desde un link.
        </p>
      ) : rows.length === 0 ? (
        <p className="px-1 text-sm text-[var(--color-muted)]">Ninguna con este filtro.</p>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-[var(--color-border)] md:block">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-surface-2)] text-left text-xs text-[var(--color-muted)]">
                <tr>
                  <th className="w-8 px-3 py-2">
                    {pendingRows.length > 0 && <input type="checkbox" checked={allPicked} onChange={toggleAll} aria-label="Elegir todas las pendientes" />}
                  </th>
                  <th className="px-3 py-2">Persona</th>
                  <th className="px-3 py-2">Link</th>
                  <th className="px-3 py-2">Llegó</th>
                  <th className="px-3 py-2">En TeRRa</th>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2" title="La edad el día de la entrada">Edad</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => (
                  <tr key={f.id} className="border-t border-[var(--color-border)]">
                    <td className="px-3 py-2">
                      {f.status === "pending" && <input type="checkbox" checked={selected.has(f.id)} onChange={() => toggle(f.id)} aria-label={`Elegir a ${f.name}`} />}
                    </td>
                    <td className="px-3 py-2">
                      <button type="button" onClick={() => setReviewId(f.id)} className="text-left font-medium hover:underline">
                        {f.name}
                      </button>
                      <div className="text-xs text-[var(--color-muted)]">{formatRutForDisplay(f.rut)}</div>
                    </td>
                    <td className="px-3 py-2">{supervisorOf[f.linkId] || "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums">{dayOf(f.submittedAt)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">{known(f)}</td>
                    <td className="px-3 py-2">{tag(f)}</td>
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums">{ageCell(f)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-2 md:hidden">
            {pendingRows.length > 0 && (
              <label className="flex min-h-8 items-center gap-2 px-1 text-sm">
                <input type="checkbox" checked={allPicked} onChange={toggleAll} className="h-4 w-4" /> Elegir las pendientes ({pendingRows.length})
              </label>
            )}
            {rows.map((f) => (
              <div key={f.id} className="flex gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
                {f.status === "pending" ? (
                  <input type="checkbox" checked={selected.has(f.id)} onChange={() => toggle(f.id)} aria-label={`Elegir a ${f.name}`} className="mt-1 h-4 w-4" />
                ) : (
                  <span className="w-4" />
                )}
                <button type="button" onClick={() => setReviewId(f.id)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-medium">{f.name}</span>
                  <span className="block text-xs text-[var(--color-muted)]">
                    {formatRutForDisplay(f.rut)} · {supervisorOf[f.linkId] || "—"} · {dayOf(f.submittedAt)}
                    {known(f) ? ` · ${known(f)}` : ""}
                  </span>
                </button>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {tag(f)}
                  {minorTag(f)}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {reviewing && (
        <FormReviewModal
          form={reviewing}
          hiring={hiring}
          worker={workerOf(reviewing.rut)}
          employments={employments}
          employerName={employerName}
          principalName={principalName}
          link={links.find((l) => l.id === reviewing.linkId) || null}
          onClose={() => setReviewId(null)}
          onDone={() => {
            setReviewId(null);
            onChanged();
          }}
        />
      )}
      <ConfirmDialog
        open={!!bulk.plan}
        title="Aplicar a las fichas"
        message={bulk.plan ? planMessage(bulk.plan) : ""}
        confirmLabel={bulk.plan ? `Aplicar ${bulk.plan.items.length}` : "Aplicar"}
        busy={bulk.busy}
        progress={bulk.progress}
        onConfirm={bulk.confirm}
        onCancel={bulk.cancel}
      />
    </section>
  );
}
