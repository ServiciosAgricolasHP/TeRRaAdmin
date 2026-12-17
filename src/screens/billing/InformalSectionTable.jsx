import { Fragment } from "react";
import { CopyRut } from "../../components/CopyRut";
import { fmtCurrency } from "../../utils/format";
import { INFORMAL_STATUSES } from "../../utils/informalInvoices";
import { PaymentStatusSelect } from "./PaymentStatusSelect";
import { companyBreakdown, informalCountLabel } from "./receivablesLabels";

// Una factura informal en la tabla: lo que falta (`row.pending`) y el estado,
// que se cambia en la misma fila. Una resuelta en esta visita va atenuada y
// con lo que debía tachado; una pagada o anulada (con "Ver pagadas"), sin
// pendiente.
function InformalRow({ row, ctx }) {
  const inv = row.doc;
  const paid = Number(inv.amountPaid) || 0;
  const busy = ctx.actions.busyIds.has(inv.id);
  const num = "whitespace-nowrap px-2 py-1.5 text-right tabular-nums";
  return (
    <tr className={`border-t border-[var(--color-border)] ${row.resolved ? "opacity-60" : "hover:bg-[var(--color-surface-2)]"}`}>
      <td className="whitespace-nowrap px-2 py-1.5 font-mono text-xs">{inv.date || "—"}</td>
      <td className="max-w-[220px] truncate px-2 py-1.5 text-xs" title={ctx.placeOf(inv)}>{ctx.placeOf(inv) || "—"}</td>
      <td className="max-w-[260px] truncate px-2 py-1.5 text-xs" title={inv.detail || ""}>{inv.detail || <span className="text-[var(--color-muted)]">—</span>}</td>
      {ctx.showCompany && <td className="whitespace-nowrap px-2 py-1.5 text-xs">{ctx.companyLabel(inv.companyId)}</td>}
      <td className={`${num} font-semibold`}>{fmtCurrency(inv.amount)}</td>
      <td className={num}>{paid > 0 ? fmtCurrency(paid) : <span className="text-[var(--color-muted)]">—</span>}</td>
      <td className={`${num} font-semibold ${row.resolved ? "text-[var(--color-muted)] line-through" : "text-[var(--color-warning)]"}`}>
        {row.closed ? <span className="font-normal text-[var(--color-muted)]">—</span> : fmtCurrency(row.pending)}
      </td>
      <td className="px-2 py-1.5 text-center">
        <PaymentStatusSelect
          value={inv.paymentStatus || "unpaid"}
          statuses={INFORMAL_STATUSES}
          disabled={busy}
          onChange={(next) => ctx.actions.markStatus(row, next)}
        />
      </td>
      <td className="px-2 py-1.5 text-center">
        <button
          type="button"
          onClick={() => ctx.onOpen(inv)}
          title="Ver detalle, abonos y editar"
          className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-1.5 py-0.5 text-[10px] hover:bg-[var(--color-accent-soft)]"
        >
          ℹ
        </button>
      </td>
    </tr>
  );
}

// La sección "🧾 Informales por cobrar" de Pendientes en el escritorio: las
// facturas informales por cliente, con el total de cada uno.
export function InformalSectionTable({ groups, ctx }) {
  const cols = ctx.showCompany ? 9 : 8;
  return (
    <div className="rounded-md border border-[var(--color-border)]">
      <table className="w-full text-sm">
        <thead className="sticky top-0 z-10 bg-[var(--color-surface-2)] text-xs uppercase tracking-wide text-[var(--color-muted)]">
          <tr>
            <th className="px-2 py-2 text-left">Fecha</th>
            <th className="px-2 py-2 text-left">Faena</th>
            <th className="px-2 py-2 text-left">Detalle</th>
            {ctx.showCompany && <th className="px-2 py-2 text-left">Empresa</th>}
            <th className="px-2 py-2 text-right">Monto</th>
            <th className="px-2 py-2 text-right">Abonos</th>
            <th className="px-2 py-2 text-right">Pendiente</th>
            <th className="px-2 py-2 text-center">Estado</th>
            <th className="px-2 py-2"></th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <Fragment key={g.key}>
              <tr className="bg-[var(--color-accent-soft)]">
                <td colSpan={cols} className="px-2 py-1.5 text-xs font-semibold">
                  {g.razon || "—"}
                  {g.rut && <span className="ml-2 font-normal text-[var(--color-muted)]">· <CopyRut rut={g.rut} /></span>}
                  <span className="ml-2 font-normal text-[var(--color-muted)]">· {informalCountLabel(g.count)}</span>
                  {ctx.clientExport?.(g)}
                </td>
              </tr>
              {g.rows.map((r) => (
                <InformalRow key={r.doc.id} row={r} ctx={ctx} />
              ))}
              <tr className="border-t border-[var(--color-border)] bg-[var(--color-accent-soft)] text-xs font-semibold">
                <td colSpan={cols - 3} className="px-2 py-1.5 text-right">
                  Total {g.razon || ""}
                  {ctx.showCompany && companyBreakdown(g.byCompany, ctx.companyLabel) && (
                    <div className="text-[10px] font-normal text-[var(--color-muted)]">{companyBreakdown(g.byCompany, ctx.companyLabel)}</div>
                  )}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right text-sm tabular-nums">{fmtCurrency(g.total)}</td>
                <td colSpan={2}></td>
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
