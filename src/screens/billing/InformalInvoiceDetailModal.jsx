import { CopyRut } from "../../components/CopyRut";
import Modal, { ModalCloseButton } from "../../components/Modal";
import { fmtCurrency } from "../../utils/format";
import { INFORMAL_STATUSES } from "../../utils/informalInvoices";
import { PaymentsSection } from "./PaymentsSection";
import { PaymentStatusSelect } from "./PaymentStatusSelect";

const INFORMAL_KINDS = ["abono", "total"];

// Un dato del detalle, con su etiqueta arriba.
function Field({ label, children, wide = false }) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <div className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">{label}</div>
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

// El detalle de una factura informal en Pendientes: sus datos, el estado y
// los abonos, que se guardan al anotarlos, como en una factura del SII.
// ✏️ Editar abre el formulario encima.
export function InformalInvoiceDetailModal({ invoice, placeLabel, companyLabel, onClose, onEdit, onSetStatus, onSavePayments }) {
  const payments = Array.isArray(invoice.payments) ? invoice.payments : [];
  const amountPaid = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const balance = (Number(invoice.amount) || 0) - amountPaid;
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="🧾 Factura informal"
      footer={
        <>
          <ModalCloseButton className="min-h-[32px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-1.5 text-sm">
            Cerrar
          </ModalCloseButton>
          <button
            type="button"
            onClick={onEdit}
            className="min-h-[32px] rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)]"
          >
            ✏️ Editar
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Cliente">
            {invoice.clientName || "—"}
            {invoice.clientRut && (
              <span className="ml-2 text-[var(--color-muted)]">
                · <CopyRut rut={invoice.clientRut} />
              </span>
            )}
          </Field>
          <Field label="Estado">
            <PaymentStatusSelect value={invoice.paymentStatus || "unpaid"} statuses={INFORMAL_STATUSES} onChange={onSetStatus} className="min-h-[32px]" />
          </Field>
          <Field label="Empresa">{companyLabel(invoice.companyId)}</Field>
          <Field label="Fecha">
            <span className="font-mono">{invoice.date || "—"}</span>
          </Field>
          <Field label="Faena" wide>{placeLabel || "—"}</Field>
          <Field label="Monto (sin IVA)">
            <span className="font-semibold tabular-nums">{fmtCurrency(invoice.amount)}</span>
          </Field>
          <Field label="Detalle" wide>{invoice.detail || <span className="text-[var(--color-muted)]">—</span>}</Field>
        </div>
        <PaymentsSection
          total={invoice.amount}
          kinds={INFORMAL_KINDS}
          payments={payments}
          amountPaid={amountPaid}
          balance={balance}
          onSavePayments={onSavePayments}
        />
      </div>
    </Modal>
  );
}
