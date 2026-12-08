import { useEffect, useEffectEvent, useState } from "react";
import { serverTimestamp } from "firebase/firestore";
import { auth } from "../../firebase";
import { informalInvoicesService } from "../../services";
import { listInformalInvoices } from "../../services/informalInvoicesList";
import { attempt } from "../../utils/attempt";
import { errorText } from "../../utils/errorText";
import { INFORMAL_STATUSES, informalStatusAfter } from "../../utils/informalInvoices";

const NONE = [];

// Las facturas informales de Facturación, de su lista sincronizada
// (`listInformalInvoices`), y lo que se escribe en ellas desde Pendientes: el
// estado y los abonos. Cada escritura corrige la lista en su lugar, sin
// releer. `put` y `drop` la corrigen después de guardar o eliminar una desde
// el formulario.
export function useInformalInvoices({ toast }) {
  const [invoices, setInvoices] = useState(NONE);
  const load = async () => {
    const { value, error: err } = await attempt(() => listInformalInvoices());
    if (err) toast.error(`No se pudieron leer las facturas informales: ${errorText(err)}`);
    else setInvoices(value);
  };
  const loadOnMount = useEffectEvent(() => load());
  useEffect(() => {
    loadOnMount();
  }, []);

  const patchLocal = (id, patch) => setInvoices((prev) => prev.map((inv) => (inv.id === id ? { ...inv, ...patch } : inv)));
  const put = (saved) =>
    setInvoices((prev) => (prev.some((inv) => inv.id === saved.id) ? prev.map((inv) => (inv.id === saved.id ? saved : inv)) : [saved, ...prev]));
  const drop = (id) => setInvoices((prev) => prev.filter((inv) => inv.id !== id));
  const stamp = () => ({ paymentStatusSetAt: serverTimestamp(), paymentStatusSetBy: auth.currentUser?.uid || null });

  // Cambia el estado desde el selector de la fila o del detalle. Devuelve si
  // quedó guardado.
  const setStatus = async (inv, status) => {
    if (!INFORMAL_STATUSES.includes(status)) return false;
    if ((inv.paymentStatus || "unpaid") === status) return true;
    const { error: err } = await attempt(() => informalInvoicesService.update(inv.id, { paymentStatus: status, ...stamp() }));
    if (err) {
      toast.error(`No se pudo cambiar el estado: ${errorText(err)}`);
      return false;
    }
    patchLocal(inv.id, { paymentStatus: status });
    return true;
  };

  // Guarda los abonos con `amountPaid` (su suma); si cubren el monto, o dejan
  // de cubrirlo, el estado cambia con ellos (`informalStatusAfter`).
  const savePayments = async (inv, payments) => {
    const amountPaid = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const next = informalStatusAfter(inv, { payments });
    const patch = next ? { payments, amountPaid, paymentStatus: next } : { payments, amountPaid };
    const { error: err } = await attempt(() => informalInvoicesService.update(inv.id, next ? { ...patch, ...stamp() } : patch));
    if (err) {
      toast.error(`No se pudieron guardar los abonos: ${errorText(err)}`);
      return;
    }
    patchLocal(inv.id, patch);
  };

  return { drop, invoices, put, savePayments, setInvoices, setStatus };
}
