import { useIsMobile } from "../../../hooks/useIsMobile";
import { bankName } from "../../../utils/banks";
import { dmyOf } from "../../../utils/dates";
import { fmtCurrency } from "../../../utils/format";

// Las filas de una nómina guardada: a quién se le paga, cuánto, cómo y si ya
// salió. Una fila pagada muestra sobre qué resúmenes aterrizó su plata, que es
// lo que se deshace al revertirla.
//
// En escritorio van en una tabla, como las de la vista previa; en el teléfono,
// en tarjetas: el nombre y cómo se le paga a la izquierda, el monto y el estado
// a la derecha, y debajo dónde quedó cada peso.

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
      <span className="block truncate text-xs text-[var(--color-muted)]">
        🧾 Cheque{n ? ` N° ${n}` : ""}
        {row.cheque?.bankCode ? ` · ${bankName(row.cheque.bankCode)}` : ""}
        {row.cheque?.dueDate ? ` · ${dmyOf(row.cheque.dueDate)}` : ""}
      </span>
    );
  }
  return (
    <span className="block truncate text-xs text-[var(--color-muted)]">
      🏦 {bankName(row.bank?.bankCode)} · {row.bank?.accountNumber || "—"}
    </span>
  );
}

export function PaidRowsList({ rows = NONE, summariesById, busyCarrierId = "", onDeliver, onRevert }) {
  const isMobile = useIsMobile();

  // Dónde aterrizó su plata. Una fila que todavía no se pagó no movió nada.
  const applicationList = (row, className) =>
    (row.applications || NONE).length > 0 ? (
      <ul className={className}>
        {row.applications.map((app) => (
          <li key={`${app.paymentId}-${app.abonoId || app.amount}`}>
            {applicationText(app, summariesById?.[app.paymentId])}
          </li>
        ))}
      </ul>
    ) : null;

  const applications = (row) =>
    applicationList(row, "mt-2 space-y-0.5 border-t border-[var(--color-border)] pt-1.5 text-[11px] text-[var(--color-muted)]");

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

  if (isMobile) {
    return (
      <div className="space-y-2">
        {rows.map((row) => (
          <div key={row.carrierId} className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2">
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

  return (
    <div className="max-h-[55vh] overflow-y-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
      <table className="w-full text-sm">
        <thead className="sticky top-0 z-10 bg-[var(--color-surface-2)] text-left text-xs text-[var(--color-muted)]">
          <tr>
            <th className="px-3 py-2 font-medium">Transportista</th>
            <th className="px-3 py-2 font-medium">Cuenta o cheque</th>
            <th className="px-3 py-2 font-medium">Dónde aterrizó</th>
            <th className="px-3 py-2 font-medium">Estado</th>
            <th className="px-3 py-2 text-right font-medium">Monto</th>
            <th className="w-8 px-1 py-2"></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.carrierId} className="border-t border-[var(--color-border)]">
              <td className="max-w-[220px] truncate px-3 py-1.5 font-medium">{row.carrierName}</td>
              <td className="max-w-[220px] px-3 py-1.5">
                <MethodText row={row} />
              </td>
              <td className="px-3 py-1.5 text-[11px] text-[var(--color-muted)]">
                {applicationList(row, "space-y-0.5") || "—"}
              </td>
              <td className="px-3 py-1.5 whitespace-nowrap">
                <RowState row={row} />
              </td>
              <td className="px-3 py-1.5 text-right font-semibold whitespace-nowrap tabular-nums">
                {fmtCurrency(row.amount)}
              </td>
              <td className="px-1 py-1.5">{actions(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
