import { useMemo, useState } from "react";
import Modal, { ModalCloseButton } from "../../components/Modal";
import { AddCarrierPicker } from "./carrierPayrolls/AddCarrierPicker";
import { CarrierBankModal } from "./carrierPayrolls/CarrierBankModal";
import { CarrierPayrollChecks } from "./carrierPayrolls/CarrierPayrollChecks";
import { CarrierPayrollRows } from "./carrierPayrolls/CarrierPayrollRows";
import { useCarrierPayrollDraft } from "./carrierPayrolls/useCarrierPayrollDraft";
import { compareFortnightPeriod } from "./fortnights";
import { attempt } from "../../utils/attempt";
import { blockingOf, carrierPayrollChecks } from "../../utils/carrierPayrollChecks";
import { pendingGroupsOf } from "../../utils/carrierPayrollDraft";
import { dmyOf } from "../../utils/dates";
import { errorText } from "../../utils/errorText";
import { fmtCurrency } from "../../utils/format";
import { hasChanges } from "../../utils/formChanges";

// Generar una nómina de transporte: se agregan los transportistas uno por uno,
// que es como abre, o se traen varios de una desde un origen (una quincena, un
// rango de fechas o todo lo pendiente). La vista previa propone pagarle a cada
// uno toda su deuda, con el desglose de los resúmenes que la forman.
//
// El panel para agregar va arriba de las filas y en cualquier modo: a lo que
// trae un origen se le suma el que se elija ahí.

const NONE = [];
const SOURCES = [
  { kind: "manual", label: "Uno por uno" },
  { kind: "fortnights", label: "Por quincena" },
  { kind: "range", label: "Por fechas" },
  { kind: "all", label: "Todo lo pendiente" },
];

export function CarrierPayrollCreateModal({
  carriers = NONE,
  payments = NONE,
  fortnights = NONE,
  payrolls = NONE,
  trips = NONE,
  onClose,
  onCreate,
}) {
  const draft = useCarrierPayrollDraft({ payments, carriers, fortnights });
  const { source, setSource, rows, totals, period } = draft;
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // El transportista al que se le está completando la cuenta, sin salir.
  const [bankFor, setBankFor] = useState("");

  // Las quincenas que todavía tienen algo pendiente, de la más nueva a la más
  // vieja: son las que se pueden pagar.
  const openFortnights = fortnights.filter((f) => f.status !== "paid").sort(compareFortnightPeriod);

  // Los grupos que forman lo pendiente, de la quincena más nueva a la más
  // vieja y los sueltos al final: cada uno se puede dejar fuera.
  const groups = useMemo(() => pendingGroupsOf(payments), [payments]);
  const groupChips = useMemo(() => {
    const named = groups.fortnightIds
      .map((id) => fortnights.find((f) => f.id === id))
      .filter(Boolean)
      .sort(compareFortnightPeriod)
      .map((f) => ({ key: f.id, label: f.name, loose: false }));
    return groups.hasLoose ? [...named, { key: "loose", label: "Resúmenes sueltos", loose: true }] : named;
  }, [groups, fortnights]);

  // Lo editado sobre las filas también es trabajo sin guardar, no solo lo que
  // se escribió arriba.
  const dirty = !busy && (draft.touched || hasChanges({ name: "", notes: "" }, { name, notes }));
  const checks = useMemo(
    () => carrierPayrollChecks({ rows, payrolls, payments, trips }),
    [rows, payrolls, payments, trips],
  );
  const blocking = blockingOf(checks);
  const canSave = !busy && rows.length > 0 && totals.total > 0 && blocking.length === 0 && name.trim().length > 0;

  const toggleFortnight = (id) =>
    setSource((prev) => {
      const ids = new Set(prev.fortnightIds);
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      return { ...prev, kind: "fortnights", fortnightIds: [...ids] };
    });

  // Todo lo pendiente entra entero y se le sacan grupos: una quincena o los
  // resúmenes sueltos.
  const toggleGroup = (group) =>
    setSource((prev) => {
      if (group.loose) return { ...prev, excludeLoose: !prev.excludeLoose };
      const ids = new Set(prev.excludedFortnightIds || NONE);
      if (ids.has(group.key)) ids.delete(group.key);
      else ids.add(group.key);
      return { ...prev, excludedFortnightIds: [...ids] };
    });

  // La cuenta se guarda en la ficha; la lista de transportistas se pone al día
  // sola y la fila vuelve a armarse con ella. Pasa a transferencia, que es para
  // lo que se cargó.
  const bankSaved = () => {
    draft.setMethod(bankFor, "bank");
    setBankFor("");
  };

  const save = async () => {
    setBusy(true);
    setError("");
    const { error: err } = await attempt(() =>
      onCreate({
        name,
        notes,
        periodFrom: period.periodFrom,
        periodTo: period.periodTo,
        fortnightIds: source.kind === "fortnights" ? source.fortnightIds : [],
        rows,
      }),
    );
    setBusy(false);
    if (err) setError(errorText(err));
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Nueva nómina de transporte"
      size="2xl"
      dirty={dirty}
      busy={busy}
      section="Nueva nómina de transporte"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="flex gap-2">
            <ModalCloseButton className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm">
              Cancelar
            </ModalCloseButton>
            <button
              type="button"
              onClick={save}
              disabled={!canSave}
              className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] disabled:opacity-50"
            >
              {busy ? "Guardando…" : "Guardar nómina"}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
          <div className="min-w-[200px] flex-1">
            <label className="text-sm">
              <span className="text-xs text-[var(--color-muted)]">Nombre</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nómina de transporte 16-31 de diciembre"
                className="mt-0.5 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 outline-none focus:border-[var(--color-accent)]"
              />
            </label>
            <div className="mt-0.5 text-[10px] tabular-nums text-[var(--color-muted)]">
              {period.periodFrom || period.periodTo
                ? `Cubre ${dmyOf(period.periodFrom) || "?"} → ${dmyOf(period.periodTo) || "?"}`
                : "Sin período todavía"}
            </div>
          </div>
          <div className="flex flex-wrap items-stretch gap-2">
            <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-1.5 text-right">
              <div className="text-[10px] tracking-wide text-[var(--color-muted)] uppercase">Total</div>
              <div className="text-sm font-semibold tabular-nums">{fmtCurrency(totals.total)}</div>
              <div className="text-[10px] tabular-nums text-[var(--color-muted)]">
                {totals.carrierCount} transportista{totals.carrierCount === 1 ? "" : "s"}
              </div>
            </div>
            <div
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-right"
              title="Va en el archivo del banco, por transferencia"
            >
              <div className="text-[10px] tracking-wide text-[var(--color-muted)] uppercase">🏦 Transferencia</div>
              <div className="text-sm font-semibold tabular-nums">{fmtCurrency(totals.bankTotal)}</div>
              <div className="text-[10px] tabular-nums text-[var(--color-muted)]">
                {totals.bankCount} fila{totals.bankCount === 1 ? "" : "s"}
              </div>
            </div>
            <div
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-right"
              title="Cada cheque se entrega por su cuenta, con su banco, su número y su fecha"
            >
              <div className="text-[10px] tracking-wide text-[var(--color-muted)] uppercase">🧾 Cheque</div>
              <div className="text-sm font-semibold tabular-nums text-[var(--color-warning)]">
                {fmtCurrency(totals.chequeTotal)}
              </div>
              <div className="text-[10px] tabular-nums text-[var(--color-muted)]">
                {totals.chequeCount} fila{totals.chequeCount === 1 ? "" : "s"}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {SOURCES.map((s) => (
            <button
              key={s.kind}
              type="button"
              onClick={() =>
                setSource({ kind: s.kind, fortnightIds: [], from: "", to: "", excludedFortnightIds: [], excludeLoose: false })
              }
              className={`min-h-8 rounded-md border px-3 py-1.5 text-sm ${
                source.kind === s.kind
                  ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] font-medium text-[var(--color-accent)]"
                  : "border-[var(--color-border)] text-[var(--color-muted)]"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {source.kind === "fortnights" && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-xs text-[var(--color-muted)]">Elige las quincenas que entran:</span>
            {openFortnights.length === 0 ? (
              <span className="text-sm text-[var(--color-muted)]">No hay quincenas con algo pendiente.</span>
            ) : (
              openFortnights.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => toggleFortnight(f.id)}
                  className={`min-h-8 rounded-full border px-3 py-1 text-xs ${
                    source.fortnightIds.includes(f.id)
                      ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]"
                      : "border-[var(--color-border)] text-[var(--color-muted)]"
                  }`}
                >
                  {f.name}
                </button>
              ))
            )}
          </div>
        )}

        {source.kind === "all" && groupChips.length > 1 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-xs text-[var(--color-muted)]">Entra todo; toca lo que no quieres pagar:</span>
            {groupChips.map((group) => {
              const inside = group.loose
                ? !source.excludeLoose
                : !(source.excludedFortnightIds || NONE).includes(group.key);
              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => toggleGroup(group)}
                  className={`min-h-8 rounded-full border px-3 py-1 text-xs ${
                    inside
                      ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]"
                      : "border-[var(--color-border)] text-[var(--color-muted)] line-through"
                  }`}
                >
                  {inside ? "✓ " : ""}
                  {group.label}
                </button>
              );
            })}
          </div>
        )}

        {source.kind === "range" && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-1">
              Desde
              <input
                type="date"
                value={source.from}
                onChange={(e) => setSource((prev) => ({ ...prev, from: e.target.value }))}
                className="min-h-8 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1"
              />
            </label>
            <label className="flex items-center gap-1">
              hasta
              <input
                type="date"
                value={source.to}
                onChange={(e) => setSource((prev) => ({ ...prev, to: e.target.value }))}
                className="min-h-8 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1"
              />
            </label>
          </div>
        )}

        <AddCarrierPicker candidates={draft.addable} onAdd={draft.addRow} />

        <CarrierPayrollChecks checks={checks} />

        <CarrierPayrollRows
          rows={rows}
          emptyText={
            source.kind === "manual"
              ? "Todavía no hay nadie: elige arriba a quién le pagas."
              : "Nadie con deuda en lo elegido. Prueba con otro origen o agrégalo arriba."
          }
          markAdded={source.kind !== "manual"}
          onAmount={draft.setAmount}
          onFixBank={setBankFor}
          onMethod={draft.setMethod}
          onTogglePayment={draft.togglePayment}
          onPickAll={draft.pickAllPayments}
          onRemove={draft.removeRow}
        />

        {draft.removedCount > 0 && (
          <button
            type="button"
            onClick={draft.restoreAll}
            className="min-h-8 text-xs text-[var(--color-accent)] hover:underline"
          >
            ↩ Volver a traer {draft.removedCount} transportista{draft.removedCount === 1 ? "" : "s"}
          </button>
        )}

        <label className="block text-sm">
          <span className="text-[var(--color-muted)]">Notas</span>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5"
          />
        </label>

        {error && (
          <div className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">
            {error}
          </div>
        )}
      </div>

      {bankFor && (
        <CarrierBankModal
          carrier={carriers.find((c) => c.id === bankFor)}
          onClose={() => setBankFor("")}
          onSaved={bankSaved}
        />
      )}
    </Modal>
  );
}
