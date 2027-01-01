import { Fragment, useState } from "react";
import AmountInput from "../../../components/AmountInput";
import { useIsMobile } from "../../../hooks/useIsMobile";
import { CarrierPayrollBreakdown } from "./CarrierPayrollBreakdown";
import { bankName } from "../../../utils/banks";
import { hasBankAccount } from "../../../utils/carrierBank";
import { fmtCurrency } from "../../../utils/format";

// Las filas de la vista previa de una nómina de transporte: un transportista
// por fila, con su deuda, lo que se le paga y cómo. Cada una se despliega para
// ver de qué resúmenes sale esa deuda y elegir cuáles paga
// (`CarrierPayrollBreakdown`).
//
// En escritorio van en una tabla, como las de la nómina de trabajadores, y el
// desglose se abre como una fila debajo de la suya. En el teléfono la misma
// información va en tarjetas: siete columnas no entran en 412 px.
//
// El chip "a mano" marca al que se agregó uno por uno, y se dibuja solo cuando
// hay un origen con el que contrastarlo (`markAdded`): armada entera a mano, la
// marca estaría en todas las filas.
//
// A quien no tiene cuenta la fila se lo dice y ofrece completarla ahí mismo
// (`onFixBank`): una fila de transferencia sin cuenta no deja guardar la
// nómina, y una que nació en cheque por no tener datos se pasa a transferencia
// apenas se cargan.

const NONE = [];
const EMPTY_TEXT = "Nadie con deuda en lo elegido.";
const METHODS = [
  { value: "bank", label: "🏦 Transferencia" },
  { value: "cheque", label: "🧾 Cheque" },
];
const FIX_BANK_TITLE =
  "Completar sus datos bancarios sin salir de la nómina. Una fila por transferencia sin cuenta no entra al archivo del banco.";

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
  markAdded = true,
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

  // El nombre, que además abre y cierra el desglose.
  const nameButton = (row, open) => (
    <button
      type="button"
      onClick={() => toggle(row.carrierId)}
      title={open ? "Ocultar los resúmenes" : "Ver de qué resúmenes sale"}
      className="flex min-h-8 w-full items-center gap-1.5 text-left"
    >
      <span className="w-3 shrink-0 text-xs text-[var(--color-muted)]">{open ? "▾" : "▸"}</span>
      <span className="truncate font-medium">{row.alias}</span>
      {markAdded && row.added && (
        <span className="shrink-0 rounded-full bg-[var(--color-accent-soft)] px-1.5 py-0.5 text-[10px] text-[var(--color-accent)]">
          a mano
        </span>
      )}
    </button>
  );

  // Su cuenta, o el aviso de que no tiene con el botón para cargarla.
  const accountCell = (row) => {
    if (!hasBankAccount(row.bank)) {
      return (
        <button
          type="button"
          onClick={() => onFixBank?.(row.carrierId)}
          title={FIX_BANK_TITLE}
          className={`min-h-8 rounded-md px-2 py-1 text-left text-[11px] ${
            row.method === "bank"
              ? "bg-[var(--color-danger-soft)] text-[var(--color-danger)]"
              : "bg-[var(--color-surface-2)] text-[var(--color-muted)] hover:text-[var(--color-accent)]"
          }`}
        >
          {row.method === "bank" ? "⚠ Sin cuenta · 🏦 Completar" : "Sin cuenta · 🏦 Agregar"}
        </button>
      );
    }
    return (
      <div className="truncate text-xs text-[var(--color-muted)]" title={`${bankName(row.bank.bankCode)} · ${row.bank.accountNumber}`}>
        {bankName(row.bank.bankCode)}
        <span className="ml-1 tabular-nums">· {row.bank.accountNumber}</span>
      </div>
    );
  };

  const methodButtons = (row) => (
    <div className="inline-flex shrink-0 overflow-hidden rounded-md border border-[var(--color-border)]">
      {METHODS.map((m) => (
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

  const removeButton = (row) => (
    <button
      type="button"
      onClick={() => onRemove(row.carrierId)}
      title="Sacar de la nómina"
      className="min-h-8 min-w-8 shrink-0 text-[var(--color-muted)] hover:text-[var(--color-danger)]"
    >
      ✕
    </button>
  );

  if (isMobile) {
    return (
      <div className="space-y-2">
        {rows.map((row) => {
          const open = expanded.has(row.carrierId);
          return (
            <div key={row.carrierId} className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  {nameButton(row, open)}
                  <div className="pl-[18px] text-xs text-[var(--color-muted)]">
                    Debe <span className="tabular-nums">{fmtCurrency(row.debt)}</span> · paga {summaryCount(row)}
                  </div>
                  <div className="mt-1 pl-[18px]">{accountCell(row)}</div>
                </div>
                {removeButton(row)}
              </div>
              <div className="mt-2 flex items-start justify-between gap-2">
                {methodButtons(row)}
                {amountBlock(row)}
              </div>
              {open && <CarrierPayrollBreakdown row={row} onTogglePayment={onTogglePayment} onPickAll={onPickAll} />}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="max-h-[55vh] overflow-y-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
      <table className="w-full text-sm">
        <thead className="sticky top-0 z-10 bg-[var(--color-surface-2)] text-left text-xs text-[var(--color-muted)]">
          <tr>
            <th className="px-3 py-2 font-medium">Transportista</th>
            <th className="px-3 py-2 font-medium">Resúmenes</th>
            <th className="px-3 py-2 font-medium">Cuenta</th>
            <th className="px-3 py-2 text-right font-medium">Debe</th>
            <th className="px-3 py-2 text-right font-medium">A pagar</th>
            <th className="px-3 py-2 font-medium">Pago</th>
            <th className="w-8 px-1 py-2"></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const open = expanded.has(row.carrierId);
            return (
              <Fragment key={row.carrierId}>
                <tr className={`border-t border-[var(--color-border)] ${open ? "bg-[var(--color-surface-2)]" : ""}`}>
                  <td className="max-w-[220px] px-3 py-1.5">{nameButton(row, open)}</td>
                  <td className="px-3 py-1.5 text-xs whitespace-nowrap text-[var(--color-muted)]">{summaryCount(row)}</td>
                  <td className="max-w-[200px] px-3 py-1.5">{accountCell(row)}</td>
                  <td className="px-3 py-1.5 text-right text-xs whitespace-nowrap tabular-nums text-[var(--color-muted)]">
                    {fmtCurrency(row.debt)}
                  </td>
                  <td className="px-3 py-1.5 text-right">{amountBlock(row)}</td>
                  <td className="px-3 py-1.5">{methodButtons(row)}</td>
                  <td className="px-1 py-1.5 text-center">{removeButton(row)}</td>
                </tr>
                {open && (
                  <tr className={open ? "bg-[var(--color-surface-2)]" : ""}>
                    <td colSpan={7} className="px-3 pb-2">
                      <CarrierPayrollBreakdown row={row} onTogglePayment={onTogglePayment} onPickAll={onPickAll} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
