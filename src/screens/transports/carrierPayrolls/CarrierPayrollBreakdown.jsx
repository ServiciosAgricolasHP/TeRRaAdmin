import { fmtCurrency } from "../../../utils/format";
import { dmyOf } from "../../../utils/dates";

// El desglose de una fila de la nómina de transporte: los resúmenes de los que
// sale su deuda, en el orden en que la nómina los va a cubrir (del más antiguo
// al más nuevo), con la quincena de la que sale cada uno o "suelto" si no está
// en ninguna.
//
// Un clic tilda o destilda un resumen, y bajo cada uno van las notas: cuánta
// plata le toca, lo que ya tenía abonado y por qué uno no recibe nada.

const NONE = [];

const periodText = (s) =>
  s.periodFrom || s.periodTo ? `${dmyOf(s.periodFrom) || "?"} → ${dmyOf(s.periodTo) || "?"}` : "sin período";

// Lo que hay que saber de un resumen del desglose, además de su monto: dónde
// aterriza la plata y por qué uno no la recibe.
function summaryNotes(s) {
  const notes = [];
  if (s.picked && s.pending > 0 && s.applied === 0) notes.push({ text: "no le alcanza la plata", tone: "muted" });
  if (s.applied > 0 && s.applied < s.pending) notes.push({ text: `le abona ${fmtCurrency(s.applied)}`, tone: "accent" });
  if (!s.inSource) notes.push({ text: "más antiguo, fuera de lo elegido", tone: "warning" });
  if (s.settled) notes.push({ text: "ya abonado entero · márcalo pagado desde el resumen", tone: "muted" });
  else if (s.paid > 0) notes.push({ text: `abonado ${fmtCurrency(s.paid)} de ${fmtCurrency(s.total)}`, tone: "muted" });
  return notes;
}

const NOTE_COLOR = {
  muted: "text-[var(--color-muted)]",
  accent: "text-[var(--color-accent)]",
  warning: "text-[var(--color-warning)]",
};

export function CarrierPayrollBreakdown({ row, onTogglePayment, onPickAll }) {
  // Un resumen que ya está cubierto no se tilda: la nómina no le paga nada.
  const summaryItem = (s) => {
    const notes = summaryNotes(s);
    const line = (
      <>
        <span className="w-4 shrink-0 text-center text-[var(--color-accent)]">
          {s.pending <= 0 ? "" : s.picked ? "☑" : "☐"}
        </span>
        <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
          <span className={`shrink-0 ${s.inSource ? "" : "italic"}`}>{periodText(s)}</span>
          {s.fortnightName ? (
            <span
              title={`Está en ${s.fortnightName}`}
              className="min-w-0 truncate rounded bg-[var(--color-surface-2)] px-1 py-0.5 text-[10px]"
            >
              {s.fortnightName}
            </span>
          ) : (
            <span className="shrink-0 text-[10px]" title="No está en ninguna quincena">
              suelto
            </span>
          )}
        </span>
        <span className="shrink-0 tabular-nums text-[var(--color-text)]">{fmtCurrency(s.pending)}</span>
      </>
    );
    return (
      <li key={s.id}>
        {s.pending <= 0 ? (
          <div className="flex items-baseline gap-2 px-1 py-1 opacity-70">{line}</div>
        ) : (
          <button
            type="button"
            onClick={() => onTogglePayment(row.carrierId, s.id)}
            title={s.picked ? "Dejar este resumen fuera de la nómina" : "Volver a pagar este resumen"}
            className={`flex min-h-8 w-full items-baseline gap-2 rounded-md px-1 py-1 text-left hover:bg-[var(--color-accent-soft)] ${
              s.picked ? "" : "opacity-60"
            }`}
          >
            {line}
          </button>
        )}
        {notes.length > 0 && (
          <div className="flex flex-wrap gap-x-2 pl-7 text-[11px]">
            {notes.map((n) => (
              <span key={n.text} className={NOTE_COLOR[n.tone]}>
                {n.text}
              </span>
            ))}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="mt-2 border-t border-[var(--color-border)] pt-2">
      <div className="mb-1 px-1 text-[11px] font-medium text-[var(--color-muted)]">
        Resúmenes que paga, del más antiguo al más nuevo
      </div>
      <ul className="space-y-0.5 text-xs text-[var(--color-muted)]">
        {(row.summaries || NONE).map((s) => summaryItem(s))}
        {row.allPicked === false && (
          <li>
            <button
              type="button"
              onClick={() => onPickAll(row.carrierId)}
              className="min-h-8 px-1 text-[var(--color-accent)] hover:underline"
            >
              ↩ Volver a tildarlos todos
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}
