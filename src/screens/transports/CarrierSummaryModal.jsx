import { useMemo, useRef, useState } from "react";
import Modal from "../../components/Modal";
import { useCarriers } from "../../contexts/CarriersContext";
import { useCaptureActions } from "../../hooks/useCaptureActions";
import { localIsoDate } from "../../utils/dates";
import { fmtCurrency } from "../../utils/format";
import { carrierSummaryGroups, carrierSummaryTotals, visibleCarrierGroups } from "../../utils/carrierSummary";
import { carrierFiles } from "../../utils/transportAttachments";
import { CarrierBankModal } from "./CarrierBankModal";
import { useCopyCarrierBank } from "./useCopyCarrierBank";
import { CarrierBankPanel } from "./carrierSummaryModal/CarrierBankPanel";
import { CarrierFilesModal } from "./carrierSummaryModal/CarrierFilesModal";
import { CarrierFortnightDetail } from "./carrierSummaryModal/CarrierFortnightDetail";
import { useCarrierSummaryData } from "./carrierSummaryModal/useCarrierSummaryData";
import { PrintableCarrierSummary } from "./carrierSummaryModal/PrintableCarrierSummary";

const DEFAULT_TITLE = "RESUMEN DE TRANSPORTE";

// Título y subtítulo editados, por transportista y en este navegador.
const titlesKey = (carrierId) => `carrier_summary_titles_${carrierId}`;

function loadTitles(carrierId) {
  try {
    return JSON.parse(localStorage.getItem(titlesKey(carrierId))) || {};
  } catch {
    return {};
  }
}

function saveTitles(carrierId, titles) {
  try {
    localStorage.setItem(titlesKey(carrierId), JSON.stringify(titles));
  } catch {
    /* noop */
  }
}

const monthAgo = () => {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return localIsoDate(d);
};

// "2026-10-23" → "23-10-2026".
const dmy = (iso) => String(iso || "").split("-").reverse().join("-");

function scopeLabelOf({ includePaid, from, to }, hidePaid) {
  const hidden = hidePaid ? ", sin las quincenas ya pagadas" : "";
  if (!includePaid) return `Lo pendiente y las quincenas abiertas${hidden}`;
  const paid = from && to ? `del ${dmy(from)} al ${dmy(to)}` : from ? `desde el ${dmy(from)}` : to ? `hasta el ${dmy(to)}` : "";
  return `Lo pendiente, las quincenas abiertas y ${paid ? `lo pagado ${paid}` : "todo lo pagado"}${hidden}`;
}

const toggleClass = (on) =>
  `rounded-md border px-2 py-1 ${on ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)]" : "border-[var(--color-border)] bg-[var(--color-surface-2)] hover:bg-[var(--color-accent-soft)]"}`;
const inputClass = "rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-1 py-0.5 text-xs outline-none focus:border-[var(--color-accent)]";
const footerButton = "rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm hover:bg-[var(--color-accent-soft)] disabled:opacity-60";

// Resumen de un transportista para mirar, copiar o imprimir: sus quincenas,
// sus resúmenes sin quincena y sus vueltas sin resumen, con lo pagado y lo
// pendiente (`utils/carrierSummary.js`). Por defecto trae lo pendiente y las
// quincenas abiertas, sin las que ya tiene pagadas; "Incluir pagados" suma lo
// pagado en un rango y muestra esas quincenas. Tocar una quincena abre su
// detalle, con las mismas acciones que en la pestaña Quincenas; al cerrarse,
// si algo cambió, avisa con `onChanged`. Se monta solo mientras está abierto.
export function CarrierSummaryModal({ carrier, onClose, onChanged }) {
  const { busy, copy, download, print } = useCaptureActions();
  const [showFortnightTrips, setShowFortnightTrips] = useState(false);
  // La quincena abierta encima, y si alguna cambió mientras estaba abierto.
  const [fortnightId, setFortnightId] = useState(null);
  const [changed, setChanged] = useState(false);
  const [includePaid, setIncludePaid] = useState(false);
  const [hidePaid, setHidePaid] = useState(true);
  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(() => localIsoDate());
  const [titles, setTitles] = useState(() => loadTitles(carrier.id));
  const [showTitleEditor, setShowTitleEditor] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const printRef = useRef(null);

  const scope = includePaid ? { includePaid, from, to } : { includePaid: false, from: "", to: "" };
  const { data, loading, reload } = useCarrierSummaryData(carrier.id, scope);
  const allGroups = useMemo(() => (data ? carrierSummaryGroups(data) : []), [data]);
  const groups = useMemo(() => visibleCarrierGroups(allGroups, { hidePaid }), [allGroups, hidePaid]);
  const hiddenCount = allGroups.length - groups.length;
  const totals = useMemo(() => carrierSummaryTotals(groups), [groups]);
  const files = useMemo(() => carrierFiles(data?.allPayments), [data]);
  const refs = data ? { faenaById: data.faenaById, subfaenaById: data.subfaenaById, cycleById: data.cycleById } : {};

  const close = () => {
    onClose();
    if (changed) onChanged?.();
  };
  const fortnightChanged = () => {
    setChanged(true);
    reload();
  };

  const title = titles.main || DEFAULT_TITLE;
  const subtitle = titles.subtitle ?? (carrier.name || carrier.alias || "");
  const updateTitles = (patch) => {
    const next = { ...titles, ...patch };
    setTitles(next);
    saveTitles(carrier.id, next);
  };

  // La cuenta sale de la lista de transportistas y no de la prop: así el panel
  // la muestra al día apenas se guarda, se haya abierto el resumen desde donde
  // se haya abierto.
  const { carriers } = useCarriers();
  const fresh = carriers.find((x) => x.id === carrier.id) || carrier;
  const copyBank = useCopyCarrierBank();
  const [bankOpen, setBankOpen] = useState(false);

  const fileBase = `resumen_transporte_${String(carrier.alias || "transportista").replace(/\s+/g, "_")}`;
  const canExport = !loading && groups.length > 0;
  const handleCopy = () => copy(printRef.current);
  const handleDownload = () => download(printRef.current, `${fileBase}.png`);
  const handlePrint = () => print(printRef.current, { title: `Resumen — ${carrier.alias || ""}` });

  return (
    <Modal
      section="Resumen del transportista"
      open
      onClose={close}
      size="xl"
      title={`📊 Resumen — ${carrier.alias || carrier.name || ""}`}
      footer={
        <>
          <button onClick={close} className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm">
            Cerrar
          </button>
          <button onClick={handleCopy} disabled={!canExport || busy === "copy"} className={footerButton}>
            {busy === "copy" ? "Copiando..." : "📋 Copiar imagen"}
          </button>
          <button onClick={handleDownload} disabled={!canExport || busy === "download"} className={footerButton}>
            {busy === "download" ? "Descargando..." : "📥 Descargar PNG"}
          </button>
          <button onClick={handlePrint} disabled={!canExport} className={footerButton}>
            🖨 Imprimir
          </button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <button
          onClick={() => setShowFortnightTrips((v) => !v)}
          className={toggleClass(showFortnightTrips)}
          title="Suma las vueltas de cada quincena. Los resúmenes sin quincena y las vueltas sin resumen van siempre con sus vueltas. Tocar una quincena en la tabla la abre."
        >
          {showFortnightTrips ? "✓ " : ""}🚚 Detalle de quincenas
        </button>
        <button
          onClick={() => setHidePaid((v) => !v)}
          className={toggleClass(hidePaid)}
          title="Deja fuera las quincenas donde todos sus resúmenes ya están pagados, aunque la quincena siga abierta"
        >
          {hidePaid ? "✓ " : ""}Ocultar quincenas pagadas{hidePaid && hiddenCount > 0 ? ` (${hiddenCount})` : ""}
        </button>
        <button
          onClick={() => {
            // Pedir lo pagado es para verlo: también sus quincenas.
            if (!includePaid) setHidePaid(false);
            setIncludePaid((v) => !v);
          }}
          className={toggleClass(includePaid)}
          title="Suma lo ya pagado dentro de un rango de fechas"
        >
          {includePaid ? "✓ " : ""}Incluir pagados
        </button>
        {includePaid && (
          <span className="flex items-center gap-1">
            <span className="text-[var(--color-muted)]">desde</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
            <span className="text-[var(--color-muted)]">hasta</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
          </span>
        )}
        <button onClick={() => setShowTitleEditor((v) => !v)} className={toggleClass(false)}>
          {showTitleEditor ? "▾" : "▸"} Personalizar títulos
        </button>
        {data && (
          <button
            onClick={() => setFilesOpen(true)}
            className={toggleClass(false)}
            title="Los comprobantes y archivos de todos sus resúmenes y abonos"
          >
            📎 Archivos{files.length > 0 ? ` (${files.length})` : ""}
          </button>
        )}
        {loading && data && <span className="text-[var(--color-muted)]">Actualizando…</span>}
        {canExport && (
          <span className="ml-auto text-sm">
            <span className="text-[var(--color-muted)]">Pendiente: </span>
            <span className="font-semibold tabular-nums text-[var(--color-accent)]">{fmtCurrency(totals.pending)}</span>
          </span>
        )}
      </div>

      <CarrierBankPanel carrier={fresh} onEdit={() => setBankOpen(true)} onCopy={() => copyBank(fresh)} />

      {showTitleEditor && (
        <div className="mb-3 grid gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] p-3 md:grid-cols-2">
          <label className="block">
            <span className="block text-[10px] text-[var(--color-muted)]">Título principal</span>
            <input
              value={title}
              onChange={(e) => updateTitles({ main: e.target.value })}
              className="w-full rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-sm outline-none focus:border-[var(--color-accent)]"
            />
          </label>
          <label className="block">
            <span className="block text-[10px] text-[var(--color-muted)]">Subtítulo</span>
            <input
              value={subtitle}
              onChange={(e) => updateTitles({ subtitle: e.target.value })}
              className="w-full rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-sm outline-none focus:border-[var(--color-accent)]"
            />
          </label>
        </div>
      )}

      {!data ? (
        <div className="py-8 text-center text-sm text-[var(--color-muted)]">Cargando...</div>
      ) : groups.length === 0 ? (
        <div className="rounded-md border border-dashed border-[var(--color-border)] py-8 text-center text-sm text-[var(--color-muted)]">
          {hiddenCount > 0
            ? `No hay nada pendiente. ${hiddenCount === 1 ? "Su quincena pagada está oculta" : `Sus ${hiddenCount} quincenas pagadas están ocultas`}: se ven sin "Ocultar quincenas pagadas".`
            : includePaid
              ? "No hay nada pendiente ni pagado en ese rango."
              : "No hay nada pendiente. Con \"Incluir pagados\" se ve lo ya pagado."}
        </div>
      ) : (
        <PrintableCarrierSummary
          ref={printRef}
          carrier={carrier}
          title={title}
          subtitle={subtitle}
          dateLine={`al ${dmy(localIsoDate())}`}
          scopeLabel={scopeLabelOf(scope, hidePaid && hiddenCount > 0)}
          groups={groups}
          totals={totals}
          showFortnightTrips={showFortnightTrips}
          onOpenFortnight={setFortnightId}
          refs={refs}
        />
      )}
      {fortnightId && (
        <CarrierFortnightDetail
          fortnightId={fortnightId}
          carrierId={carrier.id}
          onClose={() => setFortnightId(null)}
          onChanged={fortnightChanged}
        />
      )}
      {filesOpen && (
        <CarrierFilesModal carrierName={carrier.alias || carrier.name || ""} files={files} onClose={() => setFilesOpen(false)} />
      )}
      {bankOpen && (
        <CarrierBankModal carrier={fresh} onClose={() => setBankOpen(false)} onSaved={() => setBankOpen(false)} />
      )}
    </Modal>
  );
}
