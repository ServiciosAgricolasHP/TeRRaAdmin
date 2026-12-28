import { useState } from "react";
import Modal, { ModalCloseButton } from "../../../components/Modal";
import { BANKS } from "../../../utils/banks";
import { fmtCurrency } from "../../../utils/format";
import { hasChanges } from "../../../utils/formChanges";

// Los datos del cheque se anotan al entregarlo, no al armar la nómina: el banco,
// el número y la fecha son el registro de lo que se le pasó al transportista.
// Entregar el cheque es lo que mueve su plata a los resúmenes.

const EMPTY = { bankCode: "", chequeNumber: "", dueDate: "" };

export function ChequeDeliverModal({ row, busy = false, onClose, onConfirm }) {
  const [form, setForm] = useState(() => ({
    bankCode: row?.cheque?.bankCode || "",
    chequeNumber: row?.cheque?.chequeNumber || "",
    dueDate: row?.cheque?.dueDate || "",
  }));

  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  return (
    <Modal
      open
      onClose={onClose}
      title={`Entregar el cheque de ${row?.carrierName || ""}`}
      size="sm"
      busy={busy}
      dirty={!busy && hasChanges(EMPTY, form)}
      section="Entregar cheque"
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-[var(--color-muted)]">
            Se le paga <span className="font-semibold tabular-nums">{fmtCurrency(row?.amount)}</span>
          </span>
          <div className="flex gap-2">
            <ModalCloseButton className="min-h-8 rounded-md border border-[var(--color-border)] px-3 text-sm">
              Cancelar
            </ModalCloseButton>
            <button
              type="button"
              onClick={() => onConfirm(form)}
              disabled={busy}
              className="min-h-8 rounded-md bg-[var(--color-accent)] px-3 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-50"
            >
              {busy ? "Marcando…" : "Marcar entregado"}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-2">
        <p className="text-sm text-[var(--color-muted)]">
          Al marcarlo entregado, el monto se reparte sobre sus resúmenes, del más antiguo al más nuevo. El cheque en sí se
          anota aparte, en Cheques y pagos, si corresponde.
        </p>
        <label className="block text-sm">
          <span className="text-[var(--color-muted)]">Banco</span>
          <select
            value={form.bankCode}
            onChange={(e) => set({ bankCode: e.target.value })}
            className="mt-1 min-h-8 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5"
          >
            <option value="">Sin indicar</option>
            {BANKS.filter((b) => b.code !== "EFE").map((b) => (
              <option key={b.code} value={b.code}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-2 md:grid-cols-2">
          <label className="block text-sm">
            <span className="text-[var(--color-muted)]">N° de cheque</span>
            <input
              value={form.chequeNumber}
              onChange={(e) => set({ chequeNumber: e.target.value.replace(/\D/g, "") })}
              inputMode="numeric"
              className="mt-1 min-h-8 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5"
            />
          </label>
          <label className="block text-sm">
            <span className="text-[var(--color-muted)]">Fecha del cheque</span>
            <input
              type="date"
              value={form.dueDate}
              onChange={(e) => set({ dueDate: e.target.value })}
              className="mt-1 min-h-8 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5"
            />
          </label>
        </div>
      </div>
    </Modal>
  );
}
