import { useId } from "react";
import ConfirmDialog from "./ConfirmDialog";
import Modal, { ModalCloseButton } from "./Modal";
import Select from "./Select";
import TextField from "./TextField";
import { useInformalInvoiceForm } from "./informalInvoiceFormModal/useInformalInvoiceForm";
import { fmtCurrency } from "../utils/format";

const BUTTON = "min-h-[32px] rounded-md px-3 py-1.5 text-sm disabled:opacity-50";

// Crear o editar una factura informal: un cobro sin documento del SII, sin
// IVA, de una empresa y una faena (la subfaena y el ciclo son opcionales). La
// abren la pestaña Pendientes de Facturación y el resumen del ciclo en modo
// Cobrar, que trae en `initial` la faena, el ciclo, el monto y el detalle.
// `notice` va arriba del formulario. Los abonos y el estado se cambian en
// Pendientes; acá solo se ve lo abonado.
export default function InformalInvoiceFormModal({ invoice = null, initial = null, notice = "", onClose, onSaved, onDeleted }) {
  const formId = useId();
  const f = useInformalInvoiceForm({ invoice, initial, onSaved, onDeleted, onClose });
  const { values } = f;
  return (
    <>
      <Modal
        open
        onClose={onClose}
        section="Factura informal"
        size="lg"
        busy={f.busy}
        dirty={f.dirty}
        title={invoice ? "🧾 Editar factura informal" : "🧾 Nueva factura informal"}
        footer={
          <>
            {f.error && <span className="mr-auto text-sm text-[var(--color-danger)]">{f.error}</span>}
            {invoice && (
              <button
                type="button"
                onClick={() => f.setConfirmDelete(true)}
                disabled={f.busy}
                className={`${BUTTON} ${f.error ? "" : "mr-auto"} border border-[var(--color-danger)] text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]`}
              >
                Eliminar
              </button>
            )}
            <ModalCloseButton disabled={f.busy} className={`${BUTTON} border border-[var(--color-border)] bg-[var(--color-surface-2)]`}>
              Cancelar
            </ModalCloseButton>
            <button
              type="submit"
              form={formId}
              disabled={f.busy}
              className={`${BUTTON} bg-[var(--color-accent)] font-medium text-[var(--color-accent-fg)]`}
            >
              {f.busy ? "Guardando..." : "Guardar"}
            </button>
          </>
        }
      >
        {/* Lo que falta lo dice el formulario en el pie (`informalInvoiceProblem`),
            no el aviso del navegador, que sale en el idioma del navegador. */}
        <form
          id={formId}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            f.save();
          }}
          className="space-y-3"
        >
          {notice && (
            <div className="rounded-md border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-3 py-2 text-sm">{notice}</div>
          )}
          <p className="text-xs text-[var(--color-muted)]">
            Un cobro sin documento del SII: no entra en los libros de compra y venta ni en el IVA, y el monto va sin IVA. Se cobra en Facturación › ⏳ Pendientes.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Empresa"
              required
              value={values.companyId}
              onChange={f.set("companyId")}
              options={f.companyOptions}
              placeholder="Elige la empresa..."
            />
            <TextField label="Fecha" type="date" required value={values.date} onChange={f.set("date")} />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Select
              label="Faena"
              required
              value={values.jobId}
              onChange={f.setJob}
              options={f.jobOptions}
              placeholder={f.placesLoading ? "Cargando..." : "Elige la faena..."}
              disabled={f.placesLoading}
            />
            <Select
              label="Subfaena"
              value={values.subjobId}
              onChange={f.setSubjob}
              options={f.subjobOptions}
              placeholder="Sin subfaena"
              disabled={!values.jobId || f.subjobOptions.length === 0}
            />
            <Select
              label="Ciclo"
              value={values.cycleId}
              onChange={f.setCycle}
              options={f.cycleOptions}
              placeholder="Sin ciclo"
              disabled={!values.jobId || f.cycleOptions.length === 0}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
            <TextField label="Cliente (nombre o razón social)" value={values.clientName} onChange={f.setClient("clientName")} />
            <TextField label="RUT del cliente" value={values.clientRut} onChange={f.setClient("clientRut")} placeholder="Opcional" />
          </div>
          <p className="-mt-2 text-[11px] text-[var(--color-muted)]">
            El cliente sale de la contraparte de la faena o la subfaena; si la faena no tiene, del dueño.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Monto (sin IVA)" type="number" required value={values.amount} onChange={f.set("amount")} placeholder="0" />
            {invoice && (
              <div className="self-end pb-2 text-xs text-[var(--color-muted)]">
                Abonado {fmtCurrency(f.amountPaid)}. Los abonos y el estado se cambian en Pendientes.
              </div>
            )}
          </div>
          <label className="block">
            <span className="mb-1 block text-sm text-[var(--color-muted)]">Detalle</span>
            <textarea
              value={values.detail}
              onChange={(e) => f.set("detail")(e.target.value)}
              rows={2}
              placeholder='Ej: "Cosecha del ciclo 3", "Arriendo del tractor en octubre"'
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
            />
          </label>
        </form>
      </Modal>
      <ConfirmDialog
        open={f.confirmDelete}
        title="Eliminar factura informal"
        message={
          f.amountPaid > 0
            ? `¿Eliminar esta factura informal? Tiene ${fmtCurrency(f.amountPaid)} en abonos, que también se pierden.`
            : "¿Eliminar esta factura informal?"
        }
        confirmLabel="Eliminar"
        danger
        busy={f.busy}
        onConfirm={f.remove}
        onCancel={() => !f.busy && f.setConfirmDelete(false)}
      />
    </>
  );
}
