import RowMenu from "../../../components/RowMenu";
import { carrierBankText, carrierBankView } from "../../../utils/carrierBank";
import { fmtCurrency } from "../../../utils/format";

// La tarjeta de un transportista en la pestaña Transportistas. Lo primero que
// muestra es cuánto se le debe, porque es lo que se mira para pagarle, y debajo
// de dónde sale esa deuda: sus resúmenes pendientes y sus vueltas sueltas. Al
// que no le deben nada se lo dice, en vez de tres cifras en cero.
//
// La tarjeta entera abre su resumen. Al pie van las dos acciones del día a día
// —sus vueltas y copiar su cuenta— y en el menú ⋯, editarlo y desactivarlo.
//
// La cuenta para transferirle va entera en la tarjeta —titular, RUT, banco y
// número—, no escondida en su ficha: es lo que se mira al pagarle, y
// 📋 Datos la copia como para pegarla en la transferencia.
//
// La banda de arriba dice de qué tipo es: propio o contratado. Un inactivo va
// apagado, lo dice junto al alias y ofrece restaurarlo.

const NO_METRICS = { pendingPaymentCount: 0, pendingPaymentTotal: 0, pendingTripCount: 0, pendingTripTotal: 0 };

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// De dónde sale la deuda: los resúmenes pendientes y las vueltas que todavía no
// están en ninguno.
function debtLine(m) {
  const parts = [];
  if (m.pendingPaymentCount > 0) parts.push(plural(m.pendingPaymentCount, "resumen", "resúmenes"));
  if (m.pendingTripCount > 0) parts.push(plural(m.pendingTripCount, "vuelta suelta", "vueltas sueltas"));
  return parts.join(" · ");
}

export function CarrierCard({
  carrier,
  metrics = NO_METRICS,
  onOpenSummary,
  onEdit,
  onBank,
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
  const bank = carrierBankView(c.bank, c.name);
  // Banda superior según tipo: propio = color de acento, contratado = ámbar.
  // Los inactivos van en gris.
  const bandColor = isInactive ? "var(--color-border)" : isOwn ? "var(--color-accent)" : "var(--color-warning)";

  const menuItems = [
    {
      icon: "🏦",
      label: bank ? "Cambiar la cuenta" : "Agregar la cuenta",
      hint: "A quién se le transfiere: titular, banco y número",
      onClick: () => onBank(c),
    },
    { icon: "✏️", label: "Editar", hint: "Su nombre, su tipo, su tarifa y sus vehículos", onClick: () => onEdit(c) },
    isInactive
      ? { icon: "↺", label: "Restaurar", hint: "Vuelve a aparecer en las listas", onClick: () => onRestore(c.id) }
      : {
          icon: "🚫",
          label: "Desactivar",
          hint: "Deja de aparecer en las listas; sus vueltas y resúmenes quedan",
          onClick: () => onDeactivate(c.id),
          danger: true,
        },
  ];

  const footerButton = "min-h-8 rounded px-2 py-1 text-xs text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]";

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
      className={`flex cursor-pointer flex-col overflow-hidden rounded-lg border bg-[var(--color-surface)] shadow-sm transition-all hover:shadow-md ${
        isInactive
          ? "border-[var(--color-border)] opacity-60"
          : "border-[var(--color-border)] hover:border-[var(--color-accent)]"
      }`}
      aria-label={`Ver el resumen de ${c.alias}`}
      title="Ver el resumen del transportista"
      style={{ borderTop: `3px solid ${bandColor}` }}
    >
      <div className="flex-1 p-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-sm" title={isOwn ? "Transportista propio" : "Transportista contratado"}>
                {isOwn ? "🏠" : "🚚"}
              </span>
              <div className="truncate font-semibold">{c.alias}</div>
              {isInactive && (
                <span className="shrink-0 rounded-full bg-[var(--color-surface-2)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted)]">
                  inactivo
                </span>
              )}
            </div>
            <div className="truncate text-xs text-[var(--color-muted)]" title={c.name}>
              {c.name}
            </div>
          </div>
          <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
            <RowMenu items={menuItems} triggerLabel={`Más acciones de ${c.alias}`} />
          </div>
        </div>

        {/* Lo que se le debe: la cifra y de dónde sale */}
        <div className="mt-2">
          {hasDebt ? (
            <>
              <div className="text-xl font-bold tabular-nums text-[var(--color-warning)]">{fmtCurrency(owed)}</div>
              <div className="text-[11px] text-[var(--color-muted)]">{debtLine(m)}</div>
            </>
          ) : (
            <div className="text-sm font-medium text-[var(--color-success)]">✓ Al día</div>
          )}
        </div>

        {bank && (
          <div
            className="mt-2 rounded-md bg-[var(--color-surface-2)] px-2 py-1.5 text-[11px]"
            title={carrierBankText(c.bank, c.name)}
          >
            <div className="truncate font-medium">🏦 {bank.holder}</div>
            {bank.rut && <div className="tabular-nums text-[var(--color-muted)]">{bank.rut}</div>}
            <div className="truncate text-[var(--color-muted)]">
              {[bank.bankName, bank.accountType].filter(Boolean).join(" · ")}
            </div>
            <div className="truncate font-medium tabular-nums">{bank.accountNumber}</div>
          </div>
        )}
        {!bank && !isOwn && !isInactive && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onBank(c);
            }}
            className="mt-2 min-h-8 text-left text-[11px] text-[var(--color-accent)] hover:underline"
          >
            🏦 Agregar datos bancarios
          </button>
        )}
        {!isOwn && c.defaultRate > 0 && (
          <div className="mt-2 text-[11px] text-[var(--color-muted)]">
            Tarifa por defecto · <span className="tabular-nums">{fmtCurrency(c.defaultRate)}</span>
          </div>
        )}

        <div className="mt-2 flex flex-wrap gap-1 text-[10px]">
          {(c.vehicles || []).map((v) => (
            <span
              key={v.alias}
              className="inline-flex items-center gap-0.5 rounded bg-[var(--color-surface-2)] px-1.5 py-0.5"
            >
              🚐 {v.alias}
              {v.plate && <span className="text-[var(--color-muted)]">({v.plate})</span>}
            </span>
          ))}
          {(c.vehicles || []).length === 0 && <span className="text-[var(--color-muted)] italic">sin vehículos</span>}
        </div>
      </div>

      <div
        className="flex items-center gap-1 border-t border-[var(--color-border)] bg-[var(--color-surface-2)] px-2 py-1"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={() => onViewTrips(c)} className={footerButton} title="Ver sus vueltas en la pestaña Vueltas">
          🚚 Vueltas
        </button>
        {c.bank && (
          <button
            onClick={() => onCopyBank(c)}
            className={footerButton}
            title="Copiar los datos bancarios para la transferencia"
          >
            📋 Datos
          </button>
        )}
      </div>
    </div>
  );
}
