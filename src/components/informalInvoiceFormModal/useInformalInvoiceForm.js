import { useEffect, useEffectEvent, useState } from "react";
import { companiesService, informalInvoicesService } from "../../services";
import { useJobPlaces } from "../../hooks/useJobPlaces";
import { useValuesChanged } from "../../hooks/useValuesChanged";
import { attempt } from "../../utils/attempt";
import { localIsoDate } from "../../utils/dates";
import { errorText } from "../../utils/errorText";
import { hasChanges } from "../../utils/formChanges";
import {
  informalClientOf,
  informalInvoicePayload,
  informalInvoiceProblem,
  informalStatusAfter,
} from "../../utils/informalInvoices";
import { formatRutForDisplay } from "../../utils/rutUtils";

const NONE = [];

// Cómo se abre el formulario: con los datos de la factura que se edita o, en
// una nueva, con lo que trae `initial` (la faena, el ciclo y el monto del
// resumen del ciclo) y la fecha de hoy. La empresa se elige siempre a mano.
function valuesOf(invoice, initial) {
  const src = invoice || initial || {};
  return {
    companyId: invoice?.companyId || "",
    jobId: src.jobId || "",
    subjobId: src.subjobId || "",
    cycleId: src.cycleId || "",
    clientRut: formatRutForDisplay(invoice?.clientRut || ""),
    clientName: invoice?.clientName || "",
    date: invoice?.date || localIsoDate(),
    amount: src.amount ? String(src.amount) : "",
    detail: src.detail || "",
  };
}

// El formulario de una factura informal: los valores, las opciones de cada
// selector (empresas, faenas, subfaenas y ciclos), el cliente que sugiere la
// faena y guardar o eliminar. Mientras no se toca el cliente, sigue a la
// faena y la subfaena elegidas (`informalClientOf`); una factura que se edita
// conserva el suyo. `onSaved` recibe la factura como quedó y `onDeleted` su
// id.
export function useInformalInvoiceForm({ invoice, initial, onSaved, onDeleted, onClose }) {
  const { jobs, subjobs, cycles, places, loading: placesLoading, error: placesError } = useJobPlaces();
  const [companies, setCompanies] = useState(NONE);
  const [values, setValues] = useState(() => valuesOf(invoice, initial));
  const [baseline, setBaseline] = useState(values);
  const [clientTouched, setClientTouched] = useState(!!invoice);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadCompanies = async () => {
    const { value, error: err } = await attempt(() => companiesService.list({ order: ["razonSocial", "asc"], cache: true, ttl: 600_000 }));
    if (err) setError(`No se pudieron leer las empresas: ${errorText(err)}`);
    else setCompanies(value);
  };
  const loadOnMount = useEffectEvent(() => loadCompanies());
  useEffect(() => {
    loadOnMount();
  }, []);

  const clientFor = (jobId, subjobId) => {
    const c = informalClientOf(places.jobsById.get(jobId), places.subjobsById.get(subjobId));
    return { clientRut: formatRutForDisplay(c.rut), clientName: c.name };
  };

  // Cuando llegan las faenas, una factura nueva sugiere el cliente de la
  // faena con que se abrió, sin contarlo como un cambio.
  if (useValuesChanged([placesLoading]) && !placesLoading && !clientTouched && values.jobId) {
    const client = clientFor(values.jobId, values.subjobId);
    setValues((v) => ({ ...v, ...client }));
    setBaseline((b) => ({ ...b, ...client }));
  }

  const withClient = (next) => (clientTouched ? next : { ...next, ...clientFor(next.jobId, next.subjobId) });
  const set = (field) => (value) => setValues((v) => ({ ...v, [field]: value }));
  const setClient = (field) => (value) => {
    setClientTouched(true);
    setValues((v) => ({ ...v, [field]: value }));
  };
  // Otra faena suelta la subfaena y el ciclo que eran de la anterior.
  const setJob = (jobId) => setValues((v) => withClient({ ...v, jobId, subjobId: "", cycleId: "" }));
  const setSubjob = (subjobId) =>
    setValues((v) => {
      const cycle = places.cyclesById.get(v.cycleId);
      const keepCycle = cycle && (!subjobId || cycle.subfaenaId === subjobId);
      return withClient({ ...v, subjobId, cycleId: keepCycle ? v.cycleId : "" });
    });
  // Un ciclo trae su faena y su subfaena.
  const setCycle = (cycleId) =>
    setValues((v) => {
      const cycle = places.cyclesById.get(cycleId);
      if (!cycle) return { ...v, cycleId: "" };
      return withClient({ ...v, cycleId, jobId: cycle.faenaId || v.jobId, subjobId: cycle.subfaenaId || v.subjobId });
    });

  const companyOptions = companies
    .filter((c) => c.enabled !== false || c.id === values.companyId)
    .map((c) => ({ value: c.id, label: c.alias || c.razonSocial }));
  const jobOptions = jobs.map((j) => ({ value: j.id, label: j.name }));
  const subjobOptions = subjobs.filter((s) => s.faenaId === values.jobId).map((s) => ({ value: s.id, label: s.name }));
  const cycleOptions = cycles
    .filter((c) => c.faenaId === values.jobId && (!values.subjobId || c.subfaenaId === values.subjobId))
    .map((c) => ({ value: c.id, label: String(c.label || "").split("/").pop().trim() || c.label || c.id }));

  const amountPaid = Number(invoice?.amountPaid) || 0;
  const save = async () => {
    const problem = informalInvoiceProblem(values, { amountPaid });
    setError(problem);
    if (problem) return;
    const payload = informalInvoicePayload(values);
    setBusy(true);
    const { value: saved, error: err } = await attempt(async () => {
      if (!invoice) {
        return informalInvoicesService.create({ ...payload, paymentStatus: "unpaid", payments: [], amountPaid: 0 });
      }
      const next = informalStatusAfter(invoice, { amount: payload.amount });
      const patch = next ? { ...payload, paymentStatus: next } : payload;
      await informalInvoicesService.update(invoice.id, patch);
      return { ...invoice, ...patch };
    });
    setBusy(false);
    if (err) {
      setError(`No se pudo guardar: ${errorText(err)}`);
      return;
    }
    onSaved?.(saved);
    onClose();
  };

  const remove = async () => {
    if (!invoice) return;
    setBusy(true);
    const { error: err } = await attempt(() => informalInvoicesService.remove(invoice.id));
    setBusy(false);
    setConfirmDelete(false);
    if (err) {
      setError(`No se pudo eliminar: ${errorText(err)}`);
      return;
    }
    onDeleted?.(invoice.id);
    onClose();
  };

  return {
    amountPaid,
    busy,
    companyOptions,
    confirmDelete,
    cycleOptions,
    dirty: !busy && hasChanges(baseline, values),
    error: error || placesError,
    jobOptions,
    placesLoading,
    remove,
    save,
    set,
    setClient,
    setConfirmDelete,
    setCycle,
    setJob,
    setSubjob,
    subjobOptions,
    values,
  };
}
