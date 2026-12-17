import { CopyRut } from "../../components/CopyRut";
import { fmtCurrency } from "../../utils/format";
import { INFORMAL_STATUSES } from "../../utils/informalInvoices";
import { PaymentStatusSelect } from "./PaymentStatusSelect";
import { companyBreakdown, informalCountLabel } from "./receivablesLabels";

// Una factura informal en el teléfono: lo mismo que la fila de
// `InformalSectionTable`, en una tarjeta, con el estado y el detalle abajo.
function InformalCard({ row, ctx }) {
  const inv = row.doc;
  const paid = Number(inv.amountPaid) || 0;
  const busy = ctx.actions.busyIds.has(inv.id);
  return (
    <div className={`px-3 py-2.5 ${row.resolved ? "opacity-60" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-muted)]">
            <span className="font-mono">{inv.date}</span>
            <span className="truncate">{ctx.placeOf(inv)}</span>
          </div>
          {inv.detail && <div className="mt-0.5 text-sm">{inv.detail}</div>}
          {ctx.showCompany && <div className="mt-0.5 truncate text-xs">🏢 {ctx.companyLabel(inv.companyId)}</div>}
        </div>
        <div className="shrink-0 text-right">
          {!row.closed && (
            <div className={`text-sm font-semibold tabular-nums ${row.resolved ? "text-[var(--color-muted)] line-through" : "text-[var(--color-warning)]"}`}>
              {fmtCurrency(row.pending)}
            </div>
          )}
          <div className="text-[10px] tabular-nums text-[var(--color-muted)]">Monto {fmtCurrency(inv.amount)}</div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {paid > 0 && <span className="text-[10px] text-[var(--color-muted)]">Abonado {fmtCurrency(paid)}</span>}
        <PaymentStatusSelect
          value={inv.paymentStatus || "unpaid"}
          statuses={INFORMAL_STATUSES}
          disabled={busy}
          onChange={(next) => ctx.actions.markStatus(row, next)}
          className="min-h-[32px]"
        />
        <button
          type="button"
          onClick={() => ctx.onOpen(inv)}
          className="ml-auto min-h-[32px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-2.5 py-1 text-xs hover:bg-[var(--color-accent-soft)]"
        >
          ℹ Detalle
        </button>
      </div>
    </div>
  );
}

// La sección "🧾 Informales por cobrar" en el teléfono: lo mismo que
// `InformalSectionTable`, en tarjetas, con el total de cada cliente como
// franja.
export function InformalSectionCards({ groups, ctx }) {
  return (
    <div className="divide-y divide-[var(--color-border)] overflow-hidden rounded-md border border-[var(--color-border)]">
      {groups.map((g) => {
        const note = ctx.showCompany ? companyBreakdown(g.byCompany, ctx.companyLabel) : "";
        return (
          <div key={g.key}>
            <div className="bg-[var(--color-accent-soft)] px-3 py-1.5 text-xs font-semibold">
              {g.razon || "—"}
              {g.rut && <span className="ml-2 font-normal text-[var(--color-muted)]">· <CopyRut rut={g.rut} className="min-h-8" /></span>}
              <span className="ml-2 font-normal text-[var(--color-muted)]">· {informalCountLabel(g.count)}</span>
              {ctx.clientExport?.(g)}
            </div>
            <div className="divide-y divide-[var(--color-border)]">
              {g.rows.map((r) => (
                <InformalCard key={r.doc.id} row={r} ctx={ctx} />
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--color-accent-soft)] px-3 py-1.5 text-xs font-semibold">
              <div className="min-w-0">
                <div>Total {g.razon || ""}</div>
                {note && <div className="text-[10px] font-normal text-[var(--color-muted)]">{note}</div>}
              </div>
              <span className="text-sm tabular-nums">{fmtCurrency(g.total)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
