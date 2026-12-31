import { useMemo, useRef, useState } from "react";
import { AttachmentsModal } from "../../components/AttachmentsModal";
import ConfirmDialog from "../../components/ConfirmDialog";
import Modal, { ModalCloseButton } from "../../components/Modal";
import { ProgressBar } from "../../components/ProgressBar";
import { useToast } from "../../contexts/ToastContext";
import { useCaptureActions } from "../../hooks/useCaptureActions";
import {
  carrierPayrollAttachments,
  payBankRows,
  payChequeRow,
  revertCarrierPayrollRow,
} from "../../services/carrierPayrollsService";
import { attempt } from "../../utils/attempt";
import { carrierPayrollProgress } from "../../utils/carrierPayment";
import { dmyOf } from "../../utils/dates";
import { errorText } from "../../utils/errorText";
import { fmtCurrency } from "../../utils/format";
import { ChequeDeliverModal } from "./carrierPayrolls/ChequeDeliverModal";
import { PaidRowsList } from "./carrierPayrolls/PaidRowsList";
import { PrintableCarrierPayroll } from "./carrierPayrolls/PrintableCarrierPayroll";
import { downloadCarrierBankFile } from "./carrierPayrolls/downloadCarrierBankFile";
import { writeCarrierPayrollXlsx } from "./carrierPayrolls/writeCarrierPayrollXlsx";

// El detalle de una nómina de transporte: sus filas, de dónde sale la hoja del
// banco y cómo se paga.
//
// El pago va en dos tiempos, como el efectivo de una nómina de trabajadores:
// las transferencias salen todas juntas y cada cheque se marca entregado por su
// cuenta. La nómina queda pagada cuando no falta ninguna fila.

const NONE = [];

const TOOL_BTN =
  "min-h-8 rounded-md border border-[var(--color-border)] px-2 text-sm hover:border-[var(--color-accent)] disabled:opacity-50";

const periodText = (p) =>
  p.periodFrom || p.periodTo ? `${dmyOf(p.periodFrom) || "?"} → ${dmyOf(p.periodTo) || "?"}` : "—";

const CHIP_TONE = {
  neutral: "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)]",
  success: "border-transparent bg-[var(--color-success-soft)] text-[var(--color-success)]",
  warning: "border-transparent bg-[var(--color-warning-soft)] text-[var(--color-warning)]",
};

function Chip({ tone = "neutral", children }) {
  return <span className={`rounded-full border px-2 py-0.5 text-[11px] whitespace-nowrap ${CHIP_TONE[tone]}`}>{children}</span>;
}

export function CarrierPayrollDetailModal({ payroll, payments = NONE, onClose, onChanged }) {
  const toast = useToast();
  const [paying, setPaying] = useState(false);
  const [progress, setProgress] = useState(null);
  const [askPay, setAskPay] = useState(false);
  const [deliver, setDeliver] = useState(null);
  const [toRevert, setToRevert] = useState(null);
  const [busyCarrierId, setBusyCarrierId] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const { busy: capturing, copy, download: downloadPng, print, run } = useCaptureActions();
  const printRef = useRef(null);

  const rows = payroll.items || NONE;
  const state = useMemo(() => carrierPayrollProgress(rows), [rows]);
  const summariesById = useMemo(
    () => Object.fromEntries(payments.map((p) => [p.id, p])),
    [payments],
  );

  const busy = paying || !!busyCarrierId || downloading || !!capturing;
  const fileBase = `nomina_transporte_${payroll.name}`.replace(/[/\\\s]+/g, "_");

  const download = async () => {
    setDownloading(true);
    const { error: err } = await attempt(() => downloadCarrierBankFile(payroll));
    setDownloading(false);
    if (err) toast.error(errorText(err));
  };

  const payBank = async () => {
    const total = state.bankPending.length;
    setPaying(true);
    setProgress({ label: "Pagando las transferencias", done: 0, total });
    let done = 0;
    const { error: err } = await attempt(() =>
      payBankRows(payroll.id, {
        onRowPaid: () => {
          done += 1;
          setProgress({ label: "Pagando las transferencias", done, total });
        },
      }),
    );
    setPaying(false);
    setProgress(null);
    setAskPay(false);
    if (err) {
      toast.error(errorText(err));
      // Lo que alcanzó a pagarse quedó guardado: la pantalla se pone al día.
      await onChanged();
      return;
    }
    toast.success(total === 1 ? "Transferencia pagada" : `${total} transferencias pagadas`);
    await onChanged();
  };

  const confirmDeliver = async (cheque) => {
    const row = deliver;
    setBusyCarrierId(row.carrierId);
    const { error: err } = await attempt(() => payChequeRow(payroll.id, row.carrierId, cheque));
    setBusyCarrierId("");
    if (err) {
      toast.error(errorText(err));
      return;
    }
    setDeliver(null);
    toast.success(`Cheque de ${row.carrierName} entregado`);
    await onChanged();
  };

  const confirmRevert = async () => {
    const row = toRevert;
    if (!row) return;
    setBusyCarrierId(row.carrierId);
    const { error: err } = await attempt(() => revertCarrierPayrollRow(payroll.id, row.carrierId));
    setBusyCarrierId("");
    setToRevert(null);
    if (err) {
      toast.error(errorText(err));
      return;
    }
    toast.success(`Pago de ${row.carrierName} deshecho`);
    await onChanged();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={payroll.name}
      size="2xl"
      busy={busy}
      section="Detalle de nómina de transporte"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm text-[var(--color-muted)]">
            {state.pendingCount === 0 ? (
              <span className="text-[var(--color-success)]">✓ Pagada entera</span>
            ) : (
              <>
                Falta pagar{" "}
                <span className="font-semibold tabular-nums text-[var(--color-text)]">
                  {fmtCurrency(state.pendingTotal)}
                </span>{" "}
                en {state.pendingCount} fila{state.pendingCount === 1 ? "" : "s"}
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <ModalCloseButton className="min-h-8 rounded-md border border-[var(--color-border)] px-3 text-sm">
              Cerrar
            </ModalCloseButton>
            {payroll.bankTotal > 0 && (
              <button
                type="button"
                onClick={download}
                disabled={busy}
                className="min-h-8 rounded-md border border-[var(--color-border)] px-3 text-sm hover:border-[var(--color-accent)] disabled:opacity-50"
              >
                {downloading ? "Bajando…" : "🏦 Hoja del banco"}
              </button>
            )}
            {state.bankPending.length > 0 && (
              <button
                type="button"
                onClick={() => setAskPay(true)}
                disabled={busy}
                className="min-h-8 rounded-md bg-[var(--color-accent)] px-3 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-50"
              >
                Pagar las transferencias
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="space-y-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] p-3">
          <ProgressBar
            label={`Pagado ${fmtCurrency(state.paidTotal)} de ${fmtCurrency(payroll.total)}`}
            done={state.paidCount}
            total={rows.length}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip>{periodText(payroll)}</Chip>
            <Chip>
              {rows.length} transportista{rows.length === 1 ? "" : "s"}
            </Chip>
            {payroll.bankTotal > 0 && (
              <Chip tone={state.bankPaid ? "success" : "neutral"}>
                🏦 {fmtCurrency(payroll.bankTotal)}
                {state.bankPaid ? " · pagadas" : ` · ${state.bankPending.length} por pagar`}
              </Chip>
            )}
            {payroll.chequeTotal > 0 && (
              <Chip tone={state.chequePending.length === 0 ? "success" : "warning"}>
                🧾 {fmtCurrency(payroll.chequeTotal)}
                {state.chequePending.length === 0
                  ? " · entregados"
                  : ` · ${state.chequePending.length} por entregar`}
              </Chip>
            )}
          </div>
        </div>

        {payroll.notes && (
          <div className="rounded-md bg-[var(--color-surface-2)] px-2 py-1.5 text-sm">{payroll.notes}</div>
        )}

        {state.chequePending.length > 0 && state.bankPending.length === 0 && (
          <div className="rounded-md bg-[var(--color-warning-soft)] px-2 py-1.5 text-sm text-[var(--color-warning)]">
            Falta entregar {state.chequePending.length} cheque{state.chequePending.length === 1 ? "" : "s"}. La nómina
            queda pendiente hasta que estén todos.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2" data-export-hide>
          <button
            type="button"
            onClick={() => setFilesOpen(true)}
            className={TOOL_BTN}
            title="La cartola, el comprobante"
          >
            📎 Adjuntos{(payroll.attachments || NONE).length > 0 && ` (${payroll.attachments.length})`}
          </button>
          <span className="hidden flex-1 md:block" />
          <button type="button" onClick={() => copy(printRef.current)} disabled={busy} className={TOOL_BTN} title="Copiar la imagen">
            {capturing === "copy" ? "Copiando…" : "📋 Copiar imagen"}
          </button>
          <button
            type="button"
            onClick={() => downloadPng(printRef.current, `${fileBase}.png`)}
            disabled={busy}
            className={TOOL_BTN}
            title="Bajar el PNG"
          >
            {capturing === "download" ? "Descargando…" : "📥 PNG"}
          </button>
          <button
            type="button"
            onClick={() => run("xlsx", () => writeCarrierPayrollXlsx(payroll))}
            disabled={busy}
            className={TOOL_BTN}
            title="Bajar el Excel"
          >
            {capturing === "xlsx" ? "…" : "📊 Excel"}
          </button>
          <button
            type="button"
            onClick={() => print(printRef.current, { title: payroll.name })}
            disabled={busy}
            className={TOOL_BTN}
            title="Imprimir"
          >
            {capturing === "print" ? "Imprimiendo…" : "🖨 Imprimir"}
          </button>
        </div>

        <PaidRowsList
          rows={rows}
          summariesById={summariesById}
          busyCarrierId={busyCarrierId}
          onDeliver={setDeliver}
          onRevert={setToRevert}
        />

        {/* Tabla imprimible fuera de pantalla, para html-to-image y outerHTML.
            Con `display: none` la captura saldría vacía. */}
        <div style={{ position: "absolute", left: -99999, top: 0, pointerEvents: "none" }} aria-hidden>
          <PrintableCarrierPayroll ref={printRef} payroll={payroll} />
        </div>
      </div>

      {filesOpen && (
        <AttachmentsModal
          title={`Adjuntos · ${payroll.name}`}
          owner={payroll}
          target={carrierPayrollAttachments}
          onClose={() => setFilesOpen(false)}
          onSaved={async (message) => {
            toast.success(message);
            await onChanged();
          }}
        />
      )}

      <ConfirmDialog
        open={askPay}
        title="Pagar las transferencias"
        message={`Se reparte ${fmtCurrency(
          state.bankPending.reduce((s, it) => s + it.amount, 0),
        )} entre ${state.bankPending.length} transportista${
          state.bankPending.length === 1 ? "" : "s"
        }, sobre sus resúmenes del más antiguo al más nuevo. Baja la hoja del banco antes, si no lo has hecho.`}
        confirmLabel="Pagar"
        busy={paying}
        progress={progress}
        onConfirm={payBank}
        onCancel={() => setAskPay(false)}
      />

      {deliver && (
        <ChequeDeliverModal
          row={deliver}
          busy={busyCarrierId === deliver.carrierId}
          onClose={() => setDeliver(null)}
          onConfirm={confirmDeliver}
        />
      )}

      <ConfirmDialog
        open={!!toRevert}
        title="Deshacer el pago de la fila"
        message={
          toRevert
            ? `Se sacan los abonos que esta nómina escribió para ${toRevert.carrierName} y vuelven a quedar pendientes los resúmenes que cerró.`
            : ""
        }
        confirmLabel="Deshacer"
        danger
        busy={busyCarrierId === toRevert?.carrierId}
        onConfirm={confirmRevert}
        onCancel={() => setToRevert(null)}
      />
    </Modal>
  );
}
