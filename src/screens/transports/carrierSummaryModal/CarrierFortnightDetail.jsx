import { useMemo } from "react";
import Modal from "../../../components/Modal";
import { useCarriers } from "../../../contexts/CarriersContext";
import { FortnightDetail } from "../FortnightDetail";
import { useFortnightDetailData } from "./useFortnightDetailData";

// La quincena que se abre desde el resumen de un transportista: el mismo
// detalle de la pestaña Quincenas, con sus acciones, y el transportista
// destacado. Después de cada cambio relee la quincena y avisa con `onChanged`.
export function CarrierFortnightDetail({ fortnightId, carrierId, onClose, onChanged }) {
  const { carriers } = useCarriers();
  const carriersById = useMemo(() => new Map(carriers.map((c) => [c.id, c])), [carriers]);
  const { data, reload } = useFortnightDetailData(fortnightId);

  if (!data) return null;
  if (!data.fortnight) return <MissingFortnight onClose={onClose} />;
  const load = async () => {
    await reload();
    onChanged();
  };
  return (
    <FortnightDetail
      fortnight={data.fortnight}
      paymentsById={data.paymentsById}
      carriers={carriers}
      carriersById={carriersById}
      faenaById={data.faenaById}
      subfaenaById={data.subfaenaById}
      cycleById={data.cycleById}
      looseSummaries={data.looseSummaries}
      highlightCarrierId={carrierId}
      load={load}
      onClose={onClose}
    />
  );
}

// La quincena se eliminó entre que se abrió el resumen y se tocó su nombre.
function MissingFortnight({ onClose }) {
  return (
    <Modal
      open
      onClose={onClose}
      title="Quincena"
      size="sm"
      footer={
        <button onClick={onClose} className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm">
          Cerrar
        </button>
      }
    >
      <p className="text-sm">Esta quincena ya no existe: se eliminó en otro equipo o en otra pestaña.</p>
    </Modal>
  );
}
