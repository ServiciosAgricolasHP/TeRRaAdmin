import { useIsMobile } from "../../../hooks/useIsMobile";
import { bankName } from "../../../utils/banks";
import { dmyOf } from "../../../utils/dates";
import { fmtCurrency } from "../../../utils/format";

// Las filas de una nómina guardada: a quién se le paga, cuánto, cómo y si ya
// salió. Una fila pagada muestra sobre qué resúmenes aterrizó su plata, que es
// lo que se deshace al revertirla.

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
    return <span className="text-xs text-[var(--color-warning)]">Pendiente</span>;
  }
  return <span className="text-xs text-[var(--color-success)]">Pagada {dmyOf(row.paidAt.slice(0, 10))}</span>;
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
  const isMobile = useIsMobile();

  const applications = (row) =>
    (row.applications || NONE).length > 0 && (
      <ul className="mt-1 space-y-0.5 text-[11px] text-[var(--color-muted)]">
        {row.applications.map((app) => (
          <li key={`${app.paymentId}-${app.abonoId || app.amount}`}>
            {applicationText(app, summariesById?.[app.paymentId])}
          </li>
        ))}
      </ul>
    );

  const actions = (row) => (
    <div className="flex items-center gap-1">
      {row.method === "cheque" && !row.paidAt && (
        <button
          type="button"
          onClick={() => onDeliver?.(row)}
          disabled={!!busyCarrierId}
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
          <div
            key={row.carrierId}
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{row.carrierName}</div>
                <MethodText row={row} />
              </div>
              <div className="text-right">
                <div className="font-semibold tabular-nums">{fmtCurrency(row.amount)}</div>
                <RowState row={row} />
              </div>
            </div>
            {applications(row)}
            <div className="mt-1 flex justify-end">{actions(row)}</div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-muted)]">
          <th className="py-1 pr-3 font-medium">Transportista</th>
          <th className="py-1 pr-3 font-medium">Cómo se le paga</th>
          <th className="py-1 pr-3 text-right font-medium whitespace-nowrap">Se le paga</th>
          <th className="py-1 pr-3 font-medium">Estado</th>
          <th className="py-1" />
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.carrierId} className="border-b border-[var(--color-border)] align-top">
            <td className="py-1.5 pr-3">
              <div className="font-medium">{row.carrierName}</div>
              {applications(row)}
            </td>
            <td className="py-1.5 pr-3">
              <MethodText row={row} />
            </td>
            <td className="py-1.5 pr-4 text-right font-semibold tabular-nums whitespace-nowrap">
              {fmtCurrency(row.amount)}
            </td>
            <td className="py-1.5 pr-3 whitespace-nowrap">
              <RowState row={row} />
            </td>
            <td className="py-1.5 text-right">{actions(row)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
