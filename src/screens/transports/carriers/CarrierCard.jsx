import { fmtCurrency } from "../../../utils/format";
import { carrierBankLine, carrierBankText } from "../../../utils/carrierBank";

// La tarjeta de un transportista en la pestaña Transportistas: quién es, cuánto
// se le debe, en cuántos resúmenes y vueltas, su cuenta y sus vehículos. La
// tarjeta entera abre su resumen, y al pie van sus acciones.
//
// La banda de arriba dice de qué tipo es: propio o contratado. Un inactivo va
// apagado y ofrece restaurarlo.

const NO_METRICS = { pendingPaymentCount: 0, pendingPaymentTotal: 0, pendingTripCount: 0, pendingTripTotal: 0 };

export function CarrierCard({
  carrier,
  metrics = NO_METRICS,
  onOpenSummary,
  onEdit,
  onViewTrips,
  onCopyBank,
  onDeactivate,
  onRestore,
}) {
  const c = carrier;
  const m = metrics;
  const owed = m.pendingPaymentTotal + m.pendingTripTotal;
  const hasDebt = owed > 0;
  const isOwn = c.type === "own";
  const isInactive = c.active === false;
  // Banda superior según tipo: propio = color de acento, contratado = ámbar.
  // Los inactivos van en gris.
  const bandColor = isOwn ? "var(--color-accent)" : "var(--color-warning)";
  const bandSoft = isOwn ? "var(--color-accent-soft)" : "var(--color-warning-soft)";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpenSummary(c)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenSummary(c);
        }
      }}
      className={`group relative cursor-pointer overflow-hidden rounded-lg border bg-[var(--color-surface)] shadow-sm transition-all hover:shadow-md ${
        isInactive ? "border-[var(--color-border)] opacity-60" : "border-[var(--color-border)] hover:border-[var(--color-accent)]"
      }`}
      title="Ver el resumen del transportista"
      style={{ borderTop: `3px solid ${isInactive ? "var(--color-border)" : bandColor}` }}
    >
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-sm">{isOwn ? "🏠" : "🚚"}</span>
              <div className="truncate font-semibold">{c.alias}</div>
            </div>
            <div className="truncate text-xs text-[var(--color-muted)]">{c.name}</div>
          </div>
          <span
            className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium"
            style={{ background: bandSoft, color: bandColor }}
          >
            {isOwn ? "propio" : "contratado"}
          </span>
        </div>

        {/* Métricas: adeudado destacado, resúmenes y vueltas */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          <div className={`rounded-md p-1.5 ${hasDebt ? "bg-[var(--color-warning-soft)]" : "bg-[var(--color-surface-2)]"}`}>
            <div className="text-[9px] uppercase tracking-wide text-[var(--color-muted)]">Adeudado</div>
            <div className={`mt-0.5 text-xs font-bold tabular-nums ${hasDebt ? "text-[var(--color-warning)]" : "text-[var(--color-muted)]"}`}>
              {hasDebt ? fmtCurrency(owed) : "—"}
            </div>
          </div>
          <div className="rounded-md bg-[var(--color-surface-2)] p-1.5">
            <div className="text-[9px] uppercase tracking-wide text-[var(--color-muted)]">Resúmenes</div>
            <div className="mt-0.5 text-xs font-bold tabular-nums">
              {m.pendingPaymentCount > 0 ? m.pendingPaymentCount : "—"}
            </div>
          </div>
          <div className="rounded-md bg-[var(--color-surface-2)] p-1.5">
            <div className="text-[9px] uppercase tracking-wide text-[var(--color-muted)]">Vueltas</div>
            <div className="mt-0.5 text-xs font-bold tabular-nums">
              {m.pendingTripCount > 0 ? m.pendingTripCount : "—"}
            </div>
          </div>
        </div>

        {!isOwn && c.defaultRate > 0 && (
          <div className="mt-2 text-[10px] text-[var(--color-muted)]">
            Tarifa por defecto · <span className="tabular-nums">{fmtCurrency(c.defaultRate)}</span>
          </div>
        )}

        {c.bank ? (
          <div className="mt-1 truncate text-[10px] text-[var(--color-muted)]" title={carrierBankText(c.bank, c.name)}>
            🏦 {carrierBankLine(c.bank)}
          </div>
        ) : (
          !isOwn && !isInactive && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(c);
              }}
              className="mt-1 min-h-[32px] text-[11px] text-[var(--color-accent)] hover:underline"
            >
              🏦 Agregar datos bancarios
            </button>
          )
        )}

        <div className="mt-2 flex flex-wrap gap-1 text-[10px]">
          {(c.vehicles || []).map((v) => (
            <span key={v.alias} className="inline-flex items-center gap-0.5 rounded bg-[var(--color-surface-2)] px-1.5 py-0.5">
              🚐 {v.alias}
              {v.plate && <span className="text-[var(--color-muted)]">({v.plate})</span>}
            </span>
          ))}
          {(c.vehicles || []).length === 0 && (
            <span className="text-[var(--color-muted)] italic">sin vehículos</span>
          )}
        </div>
      </div>

      <div
        className="flex items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-[10px] text-[var(--color-muted)] opacity-0 transition-opacity group-hover:opacity-100">
          Click para ver el resumen →
        </span>
        <div className="flex gap-1">
          <button
            onClick={() => onViewTrips(c)}
            className="rounded px-1.5 py-0.5 text-[11px] text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]"
            title="Ver sus vueltas en la pestaña Vueltas"
          >
            🚚 Vueltas
          </button>
          {c.bank && (
            <button
              onClick={() => onCopyBank(c)}
              className="rounded px-1.5 py-0.5 text-[11px] text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]"
              title="Copiar los datos bancarios para la transferencia"
            >
              📋 Datos
            </button>
          )}
          <button
            onClick={() => onEdit(c)}
            className="rounded px-1.5 py-0.5 text-[11px] text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]"
          >
            Editar
          </button>
          {!isInactive ? (
            <button
              onClick={() => onDeactivate(c.id)}
              className="rounded px-1.5 py-0.5 text-[11px] text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
            >
              Desactivar
            </button>
          ) : (
            <button
              onClick={() => onRestore(c.id)}
              className="rounded px-1.5 py-0.5 text-[11px] text-[var(--color-success)] hover:bg-[var(--color-accent-soft)]"
            >
              Restaurar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
