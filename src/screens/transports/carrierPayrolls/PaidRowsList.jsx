import { bankName } from "../../../utils/banks";
import { dmyOf } from "../../../utils/dates";
import { fmtCurrency } from "../../../utils/format";

// Las filas de una nómina guardada: a quién se le paga, cuánto, cómo y si ya
// salió. Una fila pagada muestra sobre qué resúmenes aterrizó su plata, que es
// lo que se deshace al revertirla.
//
// La tarjeta es la misma en escritorio y en el teléfono: el nombre y cómo se le
// paga a la izquierda, el monto y el estado a la derecha, y debajo dónde quedó
// cada peso.

const NONE = [];

const periodText = (s) =>
  s?.periodFrom || s?.periodTo ? `${dmyOf(s.periodFrom) || "?"} → ${dmyOf(s.periodTo) || "?"}` : "sin período";

// Dónde quedó cada peso de la fila: el resumen que cerró o el que recibió el
// abono. Un resumen que ya no existe se nombra igual, por su monto.
function applicationText(app, summary) {
  const dónde = summary ? periodText(summary) : "resumen eliminado";
  return `${app.kind === "settle" ? "cerró" : "abonó"} ${fmtCurrency(app.amount)} · ${dónde}`;
}

function RowState({ row }) {
  if (!row.paidAt) {
    return (
      <span className="rounded-full bg-[var(--color-warning-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-warning)]">
        Pendiente
      </span>
    );
  }
  return (
    <span className="rounded-full bg-[var(--color-success-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-success)]">
      ✓ Pagada {dmyOf(row.paidAt.slice(0, 10))}
    </span>
  );
}

function MethodText({ row }) {
  if (row.method === "cheque") {
    const n = row.cheque?.chequeNumber;
    return (
      <span className="text-xs text-[var(--color-muted)]">
        🧾 Cheque{n ? ` N° ${n}` : ""}
        {row.cheque?.bankCode ? ` · ${bankName(row.cheque.bankCode)}` : ""}
        {row.cheque?.dueDate ? ` · ${dmyOf(row.cheque.dueDate)}` : ""}
      </span>
    );
  }
  return (
    <span className="text-xs text-[var(--color-muted)]">
      🏦 {bankName(row.bank?.bankCode)} · {row.bank?.accountNumber || "—"}
    </span>
  );
}

export function PaidRowsList({ rows = NONE, summariesById, busyCarrierId = "", onDeliver, onRevert }) {
  const applications = (row) =>
    (row.applications || NONE).length > 0 && (
      <ul className="mt-2 space-y-0.5 border-t border-[var(--color-border)] pt-1.5 text-[11px] text-[var(--color-muted)]">
        {row.applications.map((app) => (
          <li key={`${app.paymentId}-${app.abonoId || app.amount}`}>
            {applicationText(app, summariesById?.[app.paymentId])}
          </li>
        ))}
      </ul>
    );

  const actions = (row) => (
    <div className="flex shrink-0 items-center gap-1">
      {row.method === "cheque" && !row.paidAt && (
        <button
          type="button"
          onClick={() => onDeliver?.(row)}
          disabled={!!busyCarrierId}
          title="Marcar el cheque como entregado"
          className="min-h-8 rounded-md border border-[var(--color-border)] px-2 text-xs hover:border-[var(--color-accent)] disabled:opacity-50"
        >
          {busyCarrierId === row.carrierId ? "…" : "Entregado"}
        </button>
      )}
      {row.paidAt && (
        <button
          type="button"
          onClick={() => onRevert?.(row)}
          disabled={!!busyCarrierId}
          title="Deshacer el pago de esta fila"
          className="min-h-8 min-w-8 text-[var(--color-muted)] hover:text-[var(--color-danger)] disabled:opacity-50"
        >
          {busyCarrierId === row.carrierId ? "…" : "↩"}
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-2">
      {rows.map((row) => (
        <div
          key={row.carrierId}
          className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2 md:p-3"
        >
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{row.carrierName}</div>
              <MethodText row={row} />
            </div>
            <div className="shrink-0 text-right">
              <div className="font-semibold tabular-nums">{fmtCurrency(row.amount)}</div>
              <div className="mt-0.5">
                <RowState row={row} />
              </div>
            </div>
            {actions(row)}
          </div>
          {applications(row)}
        </div>
      ))}
    </div>
  );
}
