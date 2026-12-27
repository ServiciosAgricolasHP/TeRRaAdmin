import { useEffect, useEffectEvent, useMemo, useState } from "react";
import ConfirmDialog from "../../components/ConfirmDialog";
import ScreenLoader from "../../components/ScreenLoader";
import { useCarriers } from "../../contexts/CarriersContext";
import { useToast } from "../../contexts/ToastContext";
import { createCarrierPayroll, deleteCarrierPayroll, listCarrierPayrolls } from "../../services/carrierPayrollsService";
import { fortnightsService, paymentsService, tripsService } from "../../services/transportsService";
import { attempt } from "../../utils/attempt";
import { dmyOf } from "../../utils/dates";
import { errorText } from "../../utils/errorText";
import { fmtCurrency } from "../../utils/format";
import { carrierPayrollProgress } from "../../utils/carrierPayment";
import { CarrierPayrollCreateModal } from "./CarrierPayrollCreateModal";
import { CarrierPayrollDetailModal } from "./CarrierPayrollDetailModal";
import { downloadCarrierBankFile } from "./carrierPayrolls/downloadCarrierBankFile";

// ============================================================
// PESTAÑA NÓMINAS
// ============================================================
//
// Una nómina de transporte (`carrierPayrolls`) es un pago a varios
// transportistas: de ella sale el archivo del banco de las filas que van por
// transferencia, y al pagarse reparte la plata de cada uno sobre sus resúmenes,
// del más antiguo al más nuevo. La quincena agrupa lo que se debe de un
// período; la nómina, lo que se paga y cuándo.

const periodText = (p) =>
  p.periodFrom || p.periodTo ? `${dmyOf(p.periodFrom) || "?"} → ${dmyOf(p.periodTo) || "?"}` : "—";

// El estado que muestra la lista sale de las filas: una nómina con las
// transferencias afuera y un cheque sin entregar no está pagada ni intacta.
// Una nómina que ya pagó alguna fila no se elimina: su plata está en los
// resúmenes. Primero se deshacen esos pagos.
function stateLabel(payroll) {
  const { allPaid, paidCount } = carrierPayrollProgress(payroll.items);
  if (allPaid) return { text: "Pagada", tone: "success", canDelete: false };
  if (paidCount > 0) return { text: "A medias", tone: "warning", canDelete: false };
  return { text: "Pendiente", tone: "warning", canDelete: true };
}

export function CarrierPayrollsTab() {
  const toast = useToast();
  const { carriers } = useCarriers();

  const [payrolls, setPayrolls] = useState([]);
  const [payments, setPayments] = useState([]);
  const [fortnights, setFortnights] = useState([]);
  // Las vueltas pendientes: de ahí sale el aviso de las que van sin precio.
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [downloading, setDownloading] = useState("");
  const [detailId, setDetailId] = useState("");

  const load = async () => {
    setLoading(true);
    const { error: err } = await attempt(async () => {
      const [np, py, fo, tr] = await Promise.all([
        listCarrierPayrolls(),
        paymentsService.listAll(),
        fortnightsService.listAll(),
        tripsService.listPending(),
      ]);
      setPayrolls(np);
      setPayments(py);
      setFortnights(fo);
      setTrips(tr);
    });
    setLoading(false);
    if (err) toast.error(errorText(err));
  };

  const loadOnMount = useEffectEvent(() => load());
  useEffect(() => {
    loadOnMount();
  }, []);

  // Lo que todavía se le debe a los transportistas, para que la pestaña diga si
  // hay algo que pagar antes de abrir la nómina.
  const openCount = useMemo(() => payments.filter((p) => p.status !== "paid").length, [payments]);

  const detail = useMemo(() => payrolls.find((p) => p.id === detailId) || null, [payrolls, detailId]);

  const downloadBankFile = async (payroll) => {
    setDownloading(payroll.id);
    const { error: err } = await attempt(() => downloadCarrierBankFile(payroll));
    setDownloading("");
    if (err) toast.error(errorText(err));
  };

  const remove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    const { error: err } = await attempt(() => deleteCarrierPayroll(toDelete.id));
    setDeleting(false);
    setToDelete(null);
    if (err) {
      toast.error(errorText(err));
      return;
    }
    toast.success("Nómina eliminada");
    await load();
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-[var(--color-muted)]">
          Nóminas — lo que se le transfiere o se le paga con cheque a los transportistas.
          {openCount > 0 && ` Hay ${openCount} resumen${openCount === 1 ? "" : "es"} sin pagar.`}
        </div>
        <button
          onClick={() => setCreating(true)}
          className="min-h-8 rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)]"
        >
          + Nueva nómina
        </button>
      </div>

      {loading ? (
        <ScreenLoader />
      ) : payrolls.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--color-border)] py-10 text-center text-sm text-[var(--color-muted)]">
          Aún no hay nóminas de transporte. Arma la primera con + Nueva nómina.
        </div>
      ) : (
        <div className="space-y-2">
          {payrolls.map((p) => {
            const state = stateLabel(p);
            return (
              <div
                key={p.id}
                className="flex items-center gap-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2"
              >
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    state.tone === "success"
                      ? "bg-[var(--color-success-soft)] text-[var(--color-success)]"
                      : "bg-[var(--color-warning-soft)] text-[var(--color-warning)]"
                  }`}
                >
                  {state.text}
                </span>
                <button
                  type="button"
                  onClick={() => setDetailId(p.id)}
                  className="min-w-0 flex-1 text-left"
                  title="Ver el detalle y pagar"
                >
                  <div className="truncate font-medium hover:text-[var(--color-accent)]">{p.name}</div>
                  <div className="text-xs text-[var(--color-muted)]">{periodText(p)}</div>
                </button>
                <div className="text-right text-xs">
                  <div className="text-[var(--color-muted)]">
                    {p.carrierCount} transportista{p.carrierCount === 1 ? "" : "s"}
                    {p.chequeTotal > 0 && ` · 🧾 ${fmtCurrency(p.chequeTotal)}`}
                  </div>
                  <div className="font-semibold tabular-nums">{fmtCurrency(p.total)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => downloadBankFile(p)}
                  disabled={downloading === p.id}
                  title="Bajar la hoja del banco"
                  className="min-h-8 min-w-8 text-[var(--color-muted)] hover:text-[var(--color-accent)] disabled:opacity-50"
                >
                  {downloading === p.id ? "…" : "🏦"}
                </button>
                {state.canDelete && (
                  <button
                    type="button"
                    onClick={() => setToDelete(p)}
                    title="Eliminar la nómina"
                    className="min-h-8 min-w-8 text-[var(--color-muted)] hover:text-[var(--color-danger)]"
                  >
                    ✕
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {creating && (
        <CarrierPayrollCreateModal
          carriers={carriers}
          payments={payments}
          fortnights={fortnights}
          payrolls={payrolls}
          trips={trips}
          onClose={() => setCreating(false)}
          onCreate={async ({ name, notes, periodFrom, periodTo, fortnightIds, rows }) => {
            await createCarrierPayroll({
              name,
              notes,
              periodFrom,
              periodTo,
              fortnightIds,
              items: rows.map((r) => ({
                carrierId: r.carrierId,
                carrierName: r.carrierName,
                method: r.method,
                bank: r.bank,
                paymentIds: r.paymentIds,
                pending: r.payable,
                amount: r.amount,
              })),
            });
            setCreating(false);
            toast.success("Nómina guardada");
            await load();
          }}
        />
      )}

      {detail && (
        <CarrierPayrollDetailModal
          payroll={detail}
          payments={payments}
          onClose={() => setDetailId("")}
          onChanged={load}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Eliminar la nómina"
        message={toDelete ? `Se elimina "${toDelete.name}". Los resúmenes que iba a pagar quedan como están.` : ""}
        confirmLabel="Eliminar"
        danger
        busy={deleting}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
