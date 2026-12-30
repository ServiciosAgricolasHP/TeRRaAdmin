import { fmtCurrency, fmtNumber } from "../../utils/format";

// El monto de la vuelta, con el cálculo que lo sostiene. Un transportista
// propio va en $0 a propósito; a un contratado sin tarifa se le avisa, porque
// una vuelta en $0 queda pendiente de precio.
export default function TripAmountCard({ qty, rate, amount, isOwn = false }) {
  const count = Number(qty) || 0;
  const unit = Number(rate) || 0;
  const missingRate = !isOwn && unit <= 0;
  const tone = missingRate
    ? "border-[var(--color-warning)] bg-[var(--color-warning-soft)]"
    : "border-[var(--color-accent)] bg-[var(--color-accent-soft)]";
  const amountTone = missingRate ? "text-[var(--color-warning)]" : "text-[var(--color-accent)]";

  const detail = (() => {
    if (isOwn) return "Transportista propio: no se le paga por vuelta";
    if (missingRate) return "Falta la tarifa por vuelta";
    return `${fmtNumber(count)} vuelta${count === 1 ? "" : "s"} × ${fmtCurrency(unit)}`;
  })();

  return (
    <div className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 ${tone}`}>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted)]">Monto de la vuelta</div>
        <div className="truncate text-xs text-[var(--color-muted)]">{detail}</div>
      </div>
      <div className={`shrink-0 text-xl font-semibold tabular-nums ${amountTone}`}>{fmtCurrency(amount)}</div>
    </div>
  );
}
