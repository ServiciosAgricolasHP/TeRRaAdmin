import { useState } from "react";
import AmountInput from "../../../components/AmountInput";
import { useIsMobile } from "../../../hooks/useIsMobile";
import { hasBankAccount } from "../../../utils/carrierBank";
import { fmtCurrency } from "../../../utils/format";
import { dmyOf } from "../../../utils/dates";

// Las filas de la vista previa de una nómina de transporte: un transportista
// por tarjeta, con su deuda, lo que se le paga y cómo. Cada una se despliega
// para ver de qué resúmenes sale esa deuda, en el orden en que la nómina los va
// a cubrir: del más antiguo al más nuevo.
//
// Ahí mismo se elige cuáles paga: vienen todos tildados y destildar uno lo deja
// fuera, con el monto de la fila siguiéndolos. Si el monto se baja a mano, la
// plata se reparte sobre los tildados y cada uno dice cuánto le toca.
//
// La tarjeta es la misma en escritorio y en el teléfono; lo único que cambia es
// dónde van la forma de pago y el monto: al lado del nombre o debajo.
//
// A quien no tiene cuenta la tarjeta se lo dice y ofrece completarla ahí mismo
// (`onFixBank`): una fila de transferencia sin cuenta no deja guardar la
// nómina, y una que nació en cheque por no tener datos se pasa a transferencia
// apenas se cargan.

const NONE = [];
const EMPTY_TEXT = "Nadie con deuda en lo elegido.";

const periodText = (s) =>
  s.periodFrom || s.periodTo ? `${dmyOf(s.periodFrom) || "?"} → ${dmyOf(s.periodTo) || "?"}` : "sin período";

// Lo que hay que saber de un resumen del desglose, además de su monto: dónde
// aterriza la plata y por qué uno no la recibe.
function summaryNotes(s) {
  const notes = [];
  if (s.picked && s.pending > 0 && s.applied === 0) notes.push({ text: "no le alcanza la plata", tone: "muted" });
  if (s.applied > 0 && s.applied < s.pending) notes.push({ text: `le abona ${fmtCurrency(s.applied)}`, tone: "accent" });
  if (!s.inSource) notes.push({ text: "más antiguo, fuera de lo elegido", tone: "warning" });
  if (s.settled) notes.push({ text: "ya abonado entero · márcalo pagado desde el resumen", tone: "muted" });
  else if (s.paid > 0) notes.push({ text: `abonado ${fmtCurrency(s.paid)} de ${fmtCurrency(s.total)}`, tone: "muted" });
  return notes;
}

const NOTE_COLOR = {
  muted: "text-[var(--color-muted)]",
  accent: "text-[var(--color-accent)]",
  warning: "text-[var(--color-warning)]",
};

// Cuántos resúmenes paga la fila, de los que tiene.
function summaryCount(row) {
  const all = (row.summaries || NONE).length;
  const picked = (row.summaries || NONE).filter((s) => s.picked !== false).length;
  if (picked === all) return `${all} resumen${all === 1 ? "" : "es"}`;
  return `${picked} de ${all} resúmenes`;
}

export function CarrierPayrollRows({
  rows = NONE,
  emptyText = EMPTY_TEXT,
  onAmount,
  onFixBank,
  onMethod,
  onTogglePayment,
  onPickAll,
  onRemove,
}) {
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
        {emptyText}
      </div>
    );
  }

  // Un resumen que ya está cubierto no se tilda: la nómina no le paga nada.
  const summaryItem = (row, s) => {
    const notes = summaryNotes(s);
    const line = (
      <>
        <span className="w-4 shrink-0 text-center text-[var(--color-accent)]">
          {s.pending <= 0 ? "" : s.picked ? "☑" : "☐"}
        </span>
        <span className={`min-w-0 flex-1 truncate ${s.inSource ? "" : "italic"}`}>{periodText(s)}</span>
        <span className="shrink-0 tabular-nums text-[var(--color-text)]">{fmtCurrency(s.pending)}</span>
      </>
    );
    return (
      <li key={s.id}>
        {s.pending <= 0 ? (
          <div className="flex items-baseline gap-2 px-1 py-1 opacity-70">{line}</div>
        ) : (
          <button
            type="button"
            onClick={() => onTogglePayment(row.carrierId, s.id)}
            title={s.picked ? "Dejar este resumen fuera de la nómina" : "Volver a pagar este resumen"}
            className={`flex min-h-8 w-full items-baseline gap-2 rounded-md px-1 py-1 text-left hover:bg-[var(--color-accent-soft)] ${
              s.picked ? "" : "opacity-60"
            }`}
          >
            {line}
          </button>
        )}
        {notes.length > 0 && (
          <div className="flex flex-wrap gap-x-2 pl-7 text-[11px]">
            {notes.map((n) => (
              <span key={n.text} className={NOTE_COLOR[n.tone]}>
                {n.text}
              </span>
            ))}
          </div>
        )}
      </li>
    );
  };

  const breakdown = (row) => (
    <div className="mt-2 border-t border-[var(--color-border)] pt-2">
      <div className="mb-1 px-1 text-[11px] font-medium text-[var(--color-muted)]">
        Resúmenes que paga, del más antiguo al más nuevo
      </div>
      <ul className="space-y-0.5 text-xs text-[var(--color-muted)]">
        {(row.summaries || NONE).map((s) => summaryItem(row, s))}
        {row.allPicked === false && (
          <li>
            <button
              type="button"
              onClick={() => onPickAll(row.carrierId)}
              className="min-h-8 px-1 text-[var(--color-accent)] hover:underline"
            >
              ↩ Volver a tildarlos todos
            </button>
          </li>
        )}
      </ul>
    </div>
  );

  const methodButtons = (row) => (
    <div className="inline-flex shrink-0 overflow-hidden rounded-md border border-[var(--color-border)]">
      {[
        { value: "bank", label: "🏦 Transferencia" },
        { value: "cheque", label: "🧾 Cheque" },
      ].map((m) => (
        <button
          key={m.value}
          type="button"
          onClick={() => onMethod(row.carrierId, m.value)}
          className={`min-h-8 px-2 py-1 text-xs whitespace-nowrap ${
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

  // El monto, con lo que hay que mirar debajo: que se pasó de la deuda o que
  // está abonando una parte.
  const amountBlock = (row) => (
    <div className="shrink-0 text-right">
      <AmountInput
        value={String(row.amount ?? "")}
        onChange={(text) => onAmount(row.carrierId, Number(text) || 0)}
        className={`w-32 rounded-md border bg-[var(--color-surface)] px-2 py-1 text-right text-sm font-semibold tabular-nums ${
          row.over ? "border-[var(--color-danger)] text-[var(--color-danger)]" : "border-[var(--color-border)]"
        }`}
      />
      {row.over ? (
        <div className="mt-0.5 text-[11px] tabular-nums text-[var(--color-danger)]">
          máximo {fmtCurrency(row.payable)}
        </div>
      ) : (
        row.amount < row.payable && (
          <div className="mt-0.5 text-[11px] tabular-nums text-[var(--color-accent)]">
            parte de {fmtCurrency(row.payable)}
          </div>
        )
      )}
    </div>
  );

  return (
    <div className="space-y-2">
      {rows.map((row) => {
        const open = expanded.has(row.carrierId);
        const controls = (
          <div className="flex items-start gap-2">
            {methodButtons(row)}
            {amountBlock(row)}
          </div>
        );
        return (
          <div
            key={row.carrierId}
            className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2 md:p-3"
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => toggle(row.carrierId)}
                  title={open ? "Ocultar los resúmenes" : "Ver de qué resúmenes sale"}
                  className="min-h-8 w-full text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 shrink-0 text-xs text-[var(--color-muted)]">{open ? "▾" : "▸"}</span>
                    <span className="truncate font-medium">{row.alias}</span>
                    {row.added && (
                      <span className="shrink-0 rounded-full bg-[var(--color-accent-soft)] px-1.5 py-0.5 text-[10px] text-[var(--color-accent)]">
                        a mano
                      </span>
                    )}
                  </div>
                  <div className="pl-[18px] text-xs text-[var(--color-muted)]">
                    Debe <span className="tabular-nums">{fmtCurrency(row.debt)}</span> · paga {summaryCount(row)}
                  </div>
                </button>
                {!hasBankAccount(row.bank) && (
                  <button
                    type="button"
                    onClick={() => onFixBank?.(row.carrierId)}
                    title="Completar sus datos bancarios sin salir de la nómina"
                    className={`mt-1 ml-[18px] min-h-8 rounded-md px-2 py-1 text-[11px] ${
                      row.method === "bank"
                        ? "bg-[var(--color-danger-soft)] text-[var(--color-danger)]"
                        : "bg-[var(--color-surface-2)] text-[var(--color-muted)] hover:text-[var(--color-accent)]"
                    }`}
                  >
                    {row.method === "bank"
                      ? "⚠ Sin cuenta para transferirle · 🏦 Completar"
                      : "Sin cuenta · 🏦 Agregarla para transferirle"}
                  </button>
                )}
              </div>
              {!isMobile && controls}
              <button
                type="button"
                onClick={() => onRemove(row.carrierId)}
                title="Sacar de la nómina"
                className="min-h-8 min-w-8 shrink-0 text-[var(--color-muted)] hover:text-[var(--color-danger)]"
              >
                ✕
              </button>
            </div>
            {isMobile && <div className="mt-2 flex items-start justify-between gap-2">{controls}</div>}
            {open && breakdown(row)}
          </div>
        );
      })}
    </div>
  );
}
