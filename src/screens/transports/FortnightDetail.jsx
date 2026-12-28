import { useState } from "react";
import ConfirmDialog from "../../components/ConfirmDialog";
import { useToast } from "../../contexts/ToastContext";
import { fortnightsService, paymentsService } from "../../services/transportsService";
import { fmtCurrency } from "../../utils/format";
import { attempt } from "../../utils/attempt";
import { errorText } from "../../utils/errorText";
import { FortnightDetailModal } from "./FortnightDetailModal";
import { FortnightMetaEditModal } from "./FortnightMetaEditModal";
import { payPaymentMessage } from "./fortnights";
import { paymentSplit } from "../../utils/transportPayments";
import { TypeToConfirmModal } from "./TypeToConfirmModal";

// El detalle de una quincena con sus acciones: editar su nombre y su período,
// eliminarla, agregar y sacar resúmenes, y marcar pagado o revertir la
// quincena o un resumen, con la confirmación escrita. `load` vuelve a leer lo
// que muestra quien lo abre; `onClose` lo cierra, también al eliminar la
// quincena. `highlightCarrierId` destaca los resúmenes de un transportista.
export function FortnightDetail({
  fortnight: detail, paymentsById, carriers, carriersById, faenaById, subfaenaById, cycleById, looseSummaries,
  highlightCarrierId = null, load, onClose,
}) {
  const toast = useToast();
  const [editingId, setEditingId] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [confirmPay, setConfirmPay] = useState(null);

  // Las confirmaciones de pago dicen lo que falta pagar: lo abonado ya se pagó.
  const askMarkFortnightPaid = (fortnight) => {
    const ids = fortnight.paymentIds || [];
    const pending = ids.reduce((s, pid) => s + paymentSplit(paymentsById.get(pid)).pending, 0);
    setConfirmPay({
      verb: "Pagada",
      label: `Marcar la quincena "${fortnight.name}" como PAGADA. Esto marca todos sus resúmenes (${ids.length}) y sus vueltas como pagados. Falta pagar ${fmtCurrency(pending)}.`,
      onConfirm: async () => {
        await fortnightsService.markPaid(fortnight.id);
        setConfirmPay(null);
        await load();
      },
    });
  };
  const askRevertFortnight = (fortnight) => {
    setConfirmPay({
      verb: "Revertir",
      label: `Revertir el pago de la quincena "${fortnight.name}". Esto vuelve a pendiente todos los resúmenes y vueltas.`,
      onConfirm: async () => {
        await fortnightsService.revertPaid(fortnight.id);
        setConfirmPay(null);
        await load();
      },
    });
  };
  const askMarkItemPaid = (payment) => {
    setConfirmPay({
      verb: "Pagada",
      label: payPaymentMessage(carriersById.get(payment.carrierId)?.alias || payment.carrierId, payment),
      onConfirm: async () => {
        await paymentsService.markPaid(payment.id);
        setConfirmPay(null);
        await load();
      },
    });
  };
  const askRevertItem = (payment) => {
    setConfirmPay({
      verb: "Revertir",
      label: `Revertir el pago del resumen "${carriersById.get(payment.carrierId)?.alias || payment.carrierId}".`,
      onConfirm: async () => {
        await paymentsService.revertPaid(payment.id);
        setConfirmPay(null);
        await load();
      },
    });
  };

  return (
    <>
      <FortnightDetailModal
        fortnight={detail}
        items={(detail.paymentIds || []).map((pid) => paymentsById.get(pid)).filter(Boolean)}
        carriers={carriers}
        carriersById={carriersById}
        faenaById={faenaById}
        subfaenaById={subfaenaById}
        cycleById={cycleById}
        looseSummaries={looseSummaries}
        highlightCarrierId={highlightCarrierId}
        onClose={onClose}
        onEditMeta={() => setEditingId(detail.id)}
        onDeleteFortnight={() => setConfirmDelete(detail)}
        onAddSummaries={async (ids) => { const { error: err } = await attempt(async () => { await fortnightsService.addPayments(detail.id, ids); await load(); }); if (err) toast.error(errorText(err)); }}
        onRemoveSummary={async (pid) => { const { error: err } = await attempt(async () => { await fortnightsService.removePayments(detail.id, [pid]); await load(); }); if (err) toast.error(errorText(err)); }}
        onMarkFortnightPaid={() => askMarkFortnightPaid(detail)}
        onRevertFortnight={() => askRevertFortnight(detail)}
        onMarkItemPaid={askMarkItemPaid}
        onRevertItem={askRevertItem}
        onItemChanged={async () => { await load(); }}
      />

      {editingId && (
        <FortnightMetaEditModal
          fortnight={detail}
          onClose={() => setEditingId(null)}
          onSave={async (patch) => {
            const { error: err } = await attempt(async () => { await fortnightsService.update(editingId, patch); setEditingId(null); await load(); });
            if (err) toast.error(errorText(err));
          }}
        />
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        title="Eliminar quincena"
        message={confirmDelete ? `¿Eliminar la quincena "${confirmDelete.name}"? Los resúmenes vuelven a estar sueltos (no se borran).` : ""}
        confirmLabel="Eliminar"
        danger
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          const { error: err } = await attempt(async () => { await fortnightsService.delete(confirmDelete.id); onClose(); setConfirmDelete(null); await load(); });
          if (err) toast.error(errorText(err));
        }}
      />

      {confirmPay && (
        <TypeToConfirmModal
          word={confirmPay.verb}
          title={confirmPay.verb === "Revertir" ? "Revertir pago" : "Marcar como pagada"}
          message={confirmPay.label}
          confirmLabel={confirmPay.verb === "Revertir" ? "Revertir" : "Confirmar pago"}
          danger={confirmPay.verb === "Revertir"}
          onCancel={() => setConfirmPay(null)}
          onConfirm={confirmPay.onConfirm}
        />
      )}
    </>
  );
}
