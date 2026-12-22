import { useState, useMemo, useRef } from "react";
import Modal from "../../components/Modal";
import { FileViewer } from "../../components/FileViewer";
import { useCaptureActions } from "../../hooks/useCaptureActions";
import { nextYearEnd, shiftMonths, buildPaymentReport } from "../../utils/commitments";
import { counterpartyChoices, buildCounterpartyReport } from "../../utils/counterpartyReport";
import { fmtCurrency } from "../../utils/format";
import { reportDocument } from "./paymentReportModal/reportDocument";
import { counterpartyDocument } from "./paymentReportModal/counterpartyDocument";
import { printReport } from "./paymentReportModal/printReport";
import { ReportPreview } from "./paymentReportModal/ReportPreview";
import { writeReportPdf } from "./paymentReportModal/writeReportPdf";
import { writeReportXlsx } from "./paymentReportModal/writeReportXlsx";
import { writeCounterpartyXlsx } from "./paymentReportModal/writeCounterpartyXlsx";

// Informe de deudas de Cheques y pagos, como documento PDF: resumen, lo que
// vence en los próximos 7 días y el próximo mes, los vencimientos por mes
// (detallados hasta una fecha, por defecto fin del año siguiente), si se piden,
// el detalle de cada pago pendiente (por fecha o por contraparte) y los pagos
// hechos en un rango, y al final el balance de cada deuda con la fecha en que
// queda pagada. El contenido lo arma una sola vez `reportDocument`, y lo
// dibujan igual la vista previa (HTML), que también se imprime, y el PDF.
// Con una contraparte elegida, el informe es el de ella (`counterpartyDocument`):
// lo que se le debe, con sus abonos, y su historia en un período, con los
// adjuntos de cada documento, que se abren en el visor.

const btnCls =
  "min-h-8 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm hover:bg-[var(--color-surface-2)] disabled:opacity-50";

const inputCls =
  "rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-sm outline-none focus:border-[var(--color-accent)]";

// El valor de una contraparte en el selector; vacío es el informe general.
// Lleva un prefijo porque la clave de "Sin contraparte" es vacía.
const partyValue = (key) => `k:${key}`;

// Las empresas elegidas: todas, o una.
const scopeOf = (items, companyId) => (companyId ? items.filter((c) => c.companyId === companyId) : items);

// `groupedView`: si Próximos está por contraparte, el detalle abre igual.
export default function PaymentReportModal({ items, companies, today, groupedView = false, onClose }) {
  const [companyId, setCompanyId] = useState("");
  const [party, setParty] = useState("");
  const [historyFrom, setHistoryFrom] = useState(() => shiftMonths(today, -12));
  const [historyTo, setHistoryTo] = useState("");
  const [viewing, setViewing] = useState(null);
  const [includePaid, setIncludePaid] = useState(false);
  const [paidFrom, setPaidFrom] = useState(`${today.slice(0, 7)}-01`);
  const [paidTo, setPaidTo] = useState(today);
  const [dueUntil, setDueUntil] = useState(() => nextYearEnd(today));
  const [showDetail, setShowDetail] = useState(true);
  const [groupDetail, setGroupDetail] = useState(groupedView);
  const { busy, run } = useCaptureActions();
  const previewRef = useRef(null);
  const byCounterparty = showDetail && groupDetail;

  const company = companies.find((c) => c.id === companyId);
  const companyName = company ? company.alias || company.razonSocial : "";

  const scoped = useMemo(() => scopeOf(items, companyId), [items, companyId]);
  const choices = useMemo(() => counterpartyChoices(scoped), [scoped]);
  const withPending = choices.filter((c) => c.open > 0);
  const withoutPending = choices.filter((c) => c.open === 0);
  const partyKey = party ? party.slice(2) : null;

  const report = useMemo(
    () =>
      partyKey === null
        ? buildPaymentReport(scoped, { today, includePaid, paidFrom, paidTo, dueUntil })
        : buildCounterpartyReport(scoped, { today, key: partyKey, from: historyFrom, to: historyTo, dueUntil }),
    [scoped, partyKey, today, includePaid, paidFrom, paidTo, dueUntil, historyFrom, historyTo],
  );

  const doc = useMemo(
    () =>
      partyKey === null
        ? reportDocument(report, { today, companyName, showDetail, byCounterparty, includePaid, paidFrom, paidTo })
        : counterpartyDocument(report, { today, companyName }),
    [report, partyKey, today, companyName, showDetail, byCounterparty, includePaid, paidFrom, paidTo],
  );
  const files = doc.files || [];

  // Una contraparte que no tiene documentos en la empresa elegida vuelve al
  // informe general.
  const changeCompany = (id) => {
    setCompanyId(id);
    if (partyKey !== null && !counterpartyChoices(scopeOf(items, id)).some((c) => c.key === partyKey)) setParty("");
  };

  const fileName = partyKey === null ? companyName || "todas" : report.name || "sin_contraparte";
  const fileBase = `Informe_deudas_${fileName.replace(/[^\w-]+/g, "_")}_${today}`;

  const downloadPdf = () => run("pdf", () => writeReportPdf(doc, fileBase));
  const downloadXlsx = () =>
    run("xlsx", () =>
      partyKey === null
        ? writeReportXlsx(report, { today, companyName, byCounterparty, includePaid, paidFrom, paidTo, fileBase })
        : writeCounterpartyXlsx(report, { today, companyName, fileBase }),
    );
  const print = () => run("print", () => printReport(previewRef.current.innerHTML, doc.title));

  return (
    <Modal
      open
      size="2xl"
      onClose={onClose}
      title="Informe de deudas"
      footer={
        <>
          <button
            type="button"
            className="min-h-8 rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            onClick={downloadPdf}
            disabled={!!busy}
          >
            {busy === "pdf" ? "Generando…" : "📄 Descargar PDF"}
          </button>
          <button type="button" className={btnCls} onClick={print} disabled={!!busy}>🖨 Imprimir</button>
          <button type="button" className={btnCls} onClick={downloadXlsx} disabled={!!busy}>📊 Excel</button>
        </>
      }
    >
      <div className="mb-4 flex flex-wrap items-end gap-x-4 gap-y-2 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-[var(--color-muted)]">Empresa</span>
          <select value={companyId} onChange={(e) => changeCompany(e.target.value)} className={inputCls}>
            <option value="">Todas</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.alias || c.razonSocial}</option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-[var(--color-muted)]">Contraparte</span>
          <select value={party} onChange={(e) => setParty(e.target.value)} className={`${inputCls} max-w-full sm:max-w-72`}>
            <option value="">Todas (informe general)</option>
            {withPending.length > 0 && (
              <optgroup label="Con pagos pendientes">
                {withPending.map((c) => (
                  <option key={c.key} value={partyValue(c.key)}>
                    {c.name || "Sin contraparte"} · {fmtCurrency(c.pending)}
                  </option>
                ))}
              </optgroup>
            )}
            {withoutPending.length > 0 && (
              <optgroup label="Sin pagos pendientes">
                {withoutPending.map((c) => (
                  <option key={c.key} value={partyValue(c.key)}>
                    {c.name || "Sin contraparte"}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-[var(--color-muted)]">Vencimientos hasta</span>
          <input
            type="date"
            value={dueUntil}
            onChange={(e) => setDueUntil(e.target.value)}
            className={inputCls}
            title="Lo que vence después se resume en una fila. Vacío: sin límite."
          />
        </label>
        {partyKey === null ? (
          <>
            <label className="flex min-h-8 items-center gap-2">
              <input type="checkbox" checked={showDetail} onChange={(e) => setShowDetail(e.target.checked)} />
              Detalle de cada pago pendiente
            </label>
            {showDetail && (
              <label className="flex min-h-8 items-center gap-2">
                <input type="checkbox" checked={groupDetail} onChange={(e) => setGroupDetail(e.target.checked)} />
                Agrupado por contraparte
              </label>
            )}
            <label className="flex min-h-8 items-center gap-2">
              <input type="checkbox" checked={includePaid} onChange={(e) => setIncludePaid(e.target.checked)} />
              Incluir pagos realizados
            </label>
            {includePaid && (
              <div className="flex items-center gap-2">
                <input type="date" value={paidFrom} onChange={(e) => setPaidFrom(e.target.value)} className={inputCls} title="Pagados desde" />
                <span className="text-[var(--color-muted)]">a</span>
                <input type="date" value={paidTo} onChange={(e) => setPaidTo(e.target.value)} className={inputCls} title="Pagados hasta" />
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-[var(--color-muted)]">Historial</span>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={historyFrom}
                  onChange={(e) => setHistoryFrom(e.target.value)}
                  className={inputCls}
                  title="Historial desde. Vacío: desde el primer documento."
                  aria-label="Historial desde"
                />
                <span className="text-[var(--color-muted)]">a</span>
                <input
                  type="date"
                  value={historyTo}
                  onChange={(e) => setHistoryTo(e.target.value)}
                  className={inputCls}
                  title="Historial hasta. Vacío: hasta hoy."
                  aria-label="Historial hasta"
                />
              </div>
            </div>
            {files.length > 0 && (
              <button type="button" className={btnCls} onClick={() => setViewing(0)}>
                📎 Ver adjuntos ({files.length})
              </button>
            )}
          </>
        )}
      </div>
      <div className="overflow-x-auto rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] p-2 sm:p-4">
        <div ref={previewRef}>
          <ReportPreview doc={doc} onOpenFile={setViewing} />
        </div>
      </div>
      {viewing !== null && files.length > 0 && <FileViewer files={files} startIndex={viewing} onClose={() => setViewing(null)} />}
    </Modal>
  );
}
