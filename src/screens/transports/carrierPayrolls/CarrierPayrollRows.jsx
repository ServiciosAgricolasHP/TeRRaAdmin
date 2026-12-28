import { useState } from "react";
import AmountInput from "../../../components/AmountInput";
import { useIsMobile } from "../../../hooks/useIsMobile";
import { fmtCurrency } from "../../../utils/format";
import { dmyOf } from "../../../utils/dates";

// Las filas de la vista previa de una nómina de transporte: un transportista
// por fila, con su deuda, lo que se le paga y cómo. Cada fila se despliega para
// ver de qué resúmenes sale esa deuda, en el orden en que la nómina los va a
// cubrir: del más antiguo al más nuevo.
//
// Ahí mismo se elige cuáles paga: vienen todos tildados y destildar uno lo deja
// fuera, con el monto de la fila siguiéndolos. Si el monto se baja a mano, la
// plata se reparte sobre los tildados y cada uno dice cuánto le toca.

const NONE = [];

const periodText = (s) =>
  s.periodFrom || s.periodTo ? `${dmyOf(s.periodFrom) || "?"} → ${dmyOf(s.periodTo) || "?"}` : "sin período";

// El texto de un resumen en el desglose. Uno que los abonos ya cubren no
// recibe plata: lo que le falta es la marca de pagado, desde el resumen.
function summaryNote(s) {
  if (s.settled) return "ya abonado entero · márcalo pagado desde el resumen";
  if (s.paid > 0) return `abonado ${fmtCurrency(s.paid)} de ${fmtCurrency(s.total)}`;
  return "";
}

// Cuántos resúmenes paga la fila, de los que tiene.
function summaryCount(row) {
  const all = (row.summaries || NONE).length;
  const picked = (row.summaries || NONE).filter((s) => s.picked !== false).length;
  if (picked === all) return `${all} resumen${all === 1 ? "" : "es"}`;
  return `${picked} de ${all} resúmenes`;
}

export function CarrierPayrollRows({ rows = NONE, onAmount, onMethod, onTogglePayment, onPickAll, onRemove }) {
  const isMobile = useIsMobile();
  const [expanded, setExpanded] = useState(() => new Set());

  const toggle = (id) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-[var(--color-border)] py-8 text-center text-sm text-[var(--color-muted)]">
        Nadie con deuda en lo elegido. Prueba con otro origen.
      </div>
    );
  }

  const summaryLine = (s) => (
    <>
      <span className={s.inSource ? "" : "italic"}>{periodText(s)}</span>
      <span className="tabular-nums text-[var(--color-text)]">{fmtCurrency(s.pending)}</span>
      {s.picked && s.pending > 0 && s.applied === 0 && <span>· no le alcanza la plata</span>}
      {s.applied > 0 && s.applied < s.pending && (
        <span className="text-[var(--color-accent)]">· le abona {fmtCurrency(s.applied)}</span>
      )}
      {!s.inSource && <span className="text-[var(--color-warning)]">· más antiguo, fuera de lo elegido</span>}
      {summaryNote(s) && <span>· {summaryNote(s)}</span>}
    </>
  );

  // Un resumen que ya está cubierto no se tilda: la nómina no le paga nada.
  const breakdown = (row) => (
    <ul className="space-y-1 text-xs text-[var(--color-muted)]">
      {(row.summaries || NONE).map((s) => (
        <li key={s.id}>
          {s.pending <= 0 ? (
            <div className="flex flex-wrap items-baseline gap-x-2 pl-5">{summaryLine(s)}</div>
          ) : (
            <button
              type="button"
              onClick={() => onTogglePayment(row.carrierId, s.id)}
              title={s.picked ? "Dejar este resumen fuera de la nómina" : "Volver a pagar este resumen"}
              className={`flex min-h-8 w-full flex-wrap items-baseline gap-x-2 text-left ${
                s.picked ? "" : "opacity-60"
              }`}
            >
              <span className="w-4 shrink-0 text-[var(--color-accent)]">{s.picked ? "☑" : "☐"}</span>
              {summaryLine(s)}
            </button>
          )}
        </li>
      ))}
      {row.allPicked === false && (
        <li>
          <button
            type="button"
            onClick={() => onPickAll(row.carrierId)}
            className="min-h-8 text-[var(--color-accent)] hover:underline"
          >
            ↩ Volver a tildarlos todos
          </button>
        </li>
      )}
    </ul>
  );

  const methodButtons = (row) => (
    <div className="inline-flex overflow-hidden rounded-md border border-[var(--color-border)]">
      {[
        { value: "bank", label: "🏦 Transferencia" },
        { value: "cheque", label: "🧾 Cheque" },
      ].map((m) => (
        <button
          key={m.value}
          type="button"
          onClick={() => onMethod(row.carrierId, m.value)}
          className={`min-h-8 px-2 py-1 text-xs ${
            row.method === m.value
              ? "bg-[var(--color-accent-soft)] font-medium text-[var(--color-accent)]"
              : "text-[var(--color-muted)] hover:text-[var(--color-text)]"
          }`}
        >
          {m.label}
        </button>
      ))}
    </div>
  );

  const amountField = (row) => (
    <AmountInput
      value={String(row.amount ?? "")}
      onChange={(text) => onAmount(row.carrierId, Number(text) || 0)}
      className={`w-28 rounded-md border bg-[var(--color-surface)] px-2 py-1 text-right text-sm tabular-nums ${
        row.over ? "border-[var(--color-danger)] text-[var(--color-danger)]" : "border-[var(--color-border)]"
      }`}
    />
  );

  if (isMobile) {
    return (
      <div className="space-y-2">
        {rows.map((row) => (
          <div key={row.carrierId} className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
            <div className="flex items-start gap-2">
              <button
                type="button"
                onClick={() => toggle(row.carrierId)}
                className="min-h-8 flex-1 text-left font-medium"
              >
                {expanded.has(row.carrierId) ? "▾" : "▸"} {row.alias}
              </button>
              <button
                type="button"
                onClick={() => onRemove(row.carrierId)}
                title="Sacar de la nómina"
                className="min-h-8 min-w-8 text-[var(--color-muted)] hover:text-[var(--color-danger)]"
              >
                ✕
              </button>
            </div>
            <div className="mt-1 text-xs text-[var(--color-muted)]">
              Debe <span className="tabular-nums">{fmtCurrency(row.debt)}</span> · paga {summaryCount(row)}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              {methodButtons(row)}
              {amountField(row)}
            </div>
            {expanded.has(row.carrierId) && <div className="mt-2">{breakdown(row)}</div>}
          </div>
        ))}
      </div>
    );
  }

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-muted)]">
          <th className="py-2 pr-3 font-medium">Transportista</th>
          <th className="py-2 pr-4 text-right font-medium">Debe</th>
          <th className="py-2 pr-3 font-medium">Forma de pago</th>
          <th className="py-2 pr-3 text-right font-medium">Se le paga</th>
          <th className="py-2" />
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.carrierId} className="border-b border-[var(--color-border)] align-top">
            <td className="py-2 pr-3">
              <button type="button" onClick={() => toggle(row.carrierId)} className="min-h-8 text-left">
                {expanded.has(row.carrierId) ? "▾" : "▸"} <span className="font-medium">{row.alias}</span>
                <span className="ml-2 text-xs text-[var(--color-muted)]">{summaryCount(row)}</span>
              </button>
              {expanded.has(row.carrierId) && <div className="mt-1">{breakdown(row)}</div>}
            </td>
            <td className="py-2 pr-4 text-right tabular-nums text-[var(--color-muted)] whitespace-nowrap">
              {fmtCurrency(row.debt)}
            </td>
            <td className="py-2 pr-3">{methodButtons(row)}</td>
            <td className="py-2 pr-3 text-right whitespace-nowrap">{amountField(row)}</td>
            <td className="py-2 text-right">
              <button
                type="button"
                onClick={() => onRemove(row.carrierId)}
                title="Sacar de la nómina"
                className="min-h-8 min-w-8 text-[var(--color-muted)] hover:text-[var(--color-danger)]"
              >
                ✕
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
