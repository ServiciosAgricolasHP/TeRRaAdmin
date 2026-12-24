import { useId } from "react";
import PaymentSection from "../../../../../components/PaymentSection";
import { HEALTH_INSURERS, MARITAL_STATUSES, NATIONALITIES, PENSION_FUNDS, SEXES } from "../../../../../utils/workerPersonalData";

const inputCls =
  "min-h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]";

// Cómo se escribe cada dato: de una lista cerrada, con sugerencias o a mano.
const CHOICES = { sex: SEXES, maritalStatus: MARITAL_STATUSES };
const SUGGESTIONS = { nationality: NATIONALITIES, pensionFund: PENSION_FUNDS, healthInsurance: HEALTH_INSURERS };
const INPUT_PROPS = {
  phone: { type: "tel", inputMode: "tel" },
  email: { type: "email", inputMode: "email" },
  birthDate: { type: "date" },
};

function FieldInput({ id, field, value, onChange }) {
  if (CHOICES[field]) {
    return (
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        <option value="">—</option>
        {Object.entries(CHOICES[field]).map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </select>
    );
  }
  const listId = SUGGESTIONS[field] ? `${id}-list` : undefined;
  return (
    <>
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} list={listId} className={inputCls} {...INPUT_PROPS[field]} />
      {listId && (
        <datalist id={listId}>
          {SUGGESTIONS[field].map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      )}
    </>
  );
}

// Lo que acompaña a cada dato: lo que tiene la ficha en TeRRa, lo que escribió
// la persona si se corrigió y la casilla "Usar".
function FieldNotes({ row, worker, takes, onTake }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-xs">
      <div className="min-w-0 space-y-0.5">
        {worker && (
          <p className="break-words text-[var(--color-muted)]">
            En TeRRa: {row.current || "—"}
            {row.same ? " (igual)" : ""}
          </p>
        )}
        {row.corrected && <p className="break-words text-[var(--color-warning)]">Escribió: {row.original || "—"}</p>}
      </div>
      {worker && row.choosable && (
        <label className="flex min-h-8 shrink-0 items-center gap-1.5">
          <input type="checkbox" checked={takes.has(row.key)} onChange={() => onTake(row.key)} className="h-4 w-4" />
          Usar
        </label>
      )}
    </div>
  );
}

// La corrección de una ficha de ingreso antes de aplicarla: los mismos campos
// de la ficha del trabajador, que parten de lo que escribió la persona
// (`draft`). La forma de pago usa la sección de la ficha del trabajador
// (`PaymentSection`), con sus reglas y "👥 Cuenta del líder" si el líder
// elegido tiene cuenta (`leaderAccount`). Cada dato es una tarjeta, una columna
// en el teléfono y dos en pantallas anchas.
export default function CorrectionFields({ rows, draft, onEdit, worker, takes, onTake, paymentError, leaderAccount = null }) {
  const baseId = useId();
  const bankRow = rows.find((r) => r.key === "bank");
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {rows
        .filter((r) => r.key !== "bank")
        .map((row) => {
          const id = `${baseId}-${row.key}`;
          return (
            <div key={row.key} className="min-w-0 space-y-1.5 rounded-md border border-[var(--color-border)] p-3">
              <label htmlFor={id} className="block text-sm font-medium">
                {row.label}
              </label>
              <FieldInput id={id} field={row.key} value={draft[row.key] ?? ""} onChange={(value) => onEdit(row.key, (d) => ({ ...d, [row.key]: value }))} />
              <FieldNotes row={row} worker={worker} takes={takes} onTake={onTake} />
            </div>
          );
        })}
      {bankRow && (
        <div className="min-w-0 space-y-1.5 sm:col-span-2">
          <PaymentSection form={draft} setForm={(update) => onEdit("bank", update)} leaderAccount={leaderAccount} />
          <div className="px-1">
            <FieldNotes row={bankRow} worker={worker} takes={takes} onTake={onTake} />
          </div>
          {paymentError && <p className="px-1 text-sm text-[var(--color-danger)]">{paymentError}</p>}
        </div>
      )}
    </div>
  );
}
