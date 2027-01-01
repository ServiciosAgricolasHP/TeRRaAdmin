import { useState } from "react";
import Modal, { ModalCloseButton } from "../../components/Modal";
import { useCarriers } from "../../contexts/CarriersContext";
import { attempt } from "../../utils/attempt";
import { carrierBankError, carrierBankForm, cleanCarrierBank } from "../../utils/carrierBank";
import { errorText } from "../../utils/errorText";
import { hasChanges } from "../../utils/formChanges";
import { CarrierBankFields } from "./CarrierBankFields";

// Completar la cuenta de un transportista desde donde haga falta — su resumen
// o una fila de la nómina—, sin ir a su ficha: los mismos campos de ella,
// guardados en ella. La lista de transportistas se pone al día sola, así que
// quien lo abrió ve la cuenta sin volver a empezar.
//
// Acá la cuenta tiene que quedar usable: es para transferirle, y sin RUT, banco
// y número no entra al archivo del banco.

function missingForTransfer(form) {
  const bank = cleanCarrierBank(form);
  if (!bank?.holderRut || !bank.bankCode || !bank.accountNumber) {
    return "Para transferirle hacen falta el RUT del titular, el banco y el número de cuenta.";
  }
  return null;
}

export function CarrierBankModal({ carrier, onClose, onSaved }) {
  const { updateCarrier } = useCarriers();
  const [bank, setBank] = useState(() => carrierBankForm(carrier?.bank));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    if (!carrier?.id) return;
    const bad = carrierBankError(bank) || missingForTransfer(bank);
    if (bad) {
      setError(bad);
      return;
    }
    setBusy(true);
    setError("");
    const { error: err } = await attempt(() => updateCarrier(carrier.id, { bank }));
    setBusy(false);
    if (err) {
      setError(errorText(err));
      return;
    }
    onSaved?.();
  };

  const dirty = !busy && hasChanges(carrierBankForm(carrier?.bank), bank);

  return (
    <Modal
      open
      onClose={onClose}
      title={`Cuenta de ${carrier?.alias || carrier?.name || "el transportista"}`}
      size="lg"
      dirty={dirty}
      busy={busy}
      section="Cuenta del transportista"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-[var(--color-muted)]">Queda guardada en su ficha, para todo lo que se le pague.</span>
          <div className="flex gap-2">
            <ModalCloseButton className="min-h-8 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm">
              Cancelar
            </ModalCloseButton>
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="min-h-8 rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] disabled:opacity-50"
            >
              {busy ? "Guardando…" : "Guardar la cuenta"}
            </button>
          </div>
        </div>
      }
    >
      <CarrierBankFields bank={bank} onChange={setBank} nameHint={carrier?.name} />

      {error && (
        <div className="mt-3 rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">
          {error}
        </div>
      )}
    </Modal>
  );
}
