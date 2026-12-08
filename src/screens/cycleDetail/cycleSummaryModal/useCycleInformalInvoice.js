import { useState } from "react";
import { listInformalInvoices } from "../../../services/informalInvoicesList";
import { attempt } from "../../../utils/attempt";
import { errorText } from "../../../utils/errorText";
import { cycleInformalInvoice } from "../../../utils/informalInvoices";

const EXISTING_NOTICE = "Este ciclo ya tiene esta factura informal. Para cobrar otra parte, crea una nueva en Facturación › ⏳ Pendientes.";

// "🧾 Factura informal" del resumen del ciclo en modo Cobrar: si el ciclo ya
// tiene una (sin contar las anuladas), abre esa; si no, el formulario de una
// nueva con la faena, la subfaena, el ciclo y el total a facturar del
// resumen (`total`, sin IVA). `form` es lo que recibe el formulario abierto.
export function useCycleInformalInvoice({ cycle, faena, subfaena, total, toast }) {
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true);
    const { value, error: err } = await attempt(() => listInformalInvoices());
    setBusy(false);
    if (err) {
      toast.error(`No se pudieron leer las facturas informales: ${errorText(err)}`);
      return;
    }
    const existing = cycleInformalInvoice(value, cycle?.id);
    if (existing) {
      setForm({ invoice: existing, notice: EXISTING_NOTICE });
      return;
    }
    const cycleName = String(cycle?.label || "").split("/").pop().trim();
    setForm({
      invoice: null,
      initial: {
        jobId: faena?.id || cycle?.faenaId || "",
        subjobId: subfaena?.id || cycle?.subfaenaId || "",
        cycleId: cycle?.id || "",
        amount: Math.round(Number(total) || 0),
        detail: cycleName ? `Cobro ${cycleName}` : "",
      },
    });
  };
  return { busy, close: () => setForm(null), form, open };
}
