import { useState, useEffect, useMemo } from "react";
import { useCarriers } from "../../contexts/CarriersContext";
import { paymentsService, tripsService } from "../../services/transportsService";
import { useToast } from "../../contexts/ToastContext";
import { fmtCurrency } from "../../utils/format";
import { CarrierBankModal } from "./CarrierBankModal";
import { useCopyCarrierBank } from "./useCopyCarrierBank";
import { CarrierCard } from "./carriers/CarrierCard";
import { CarrierEditModal } from "./CarrierEditModal";
import { CarrierSummaryModal } from "./CarrierSummaryModal";
import { UnpricedTripsModal } from "./UnpricedTripsModal";
import { unpricedTripsByCarrier } from "../../utils/unpricedTrips";
import { attempt } from "../../utils/attempt";
import { paymentSplit } from "../../utils/transportPayments";
import { errorText } from "../../utils/errorText";
import { filterCarriers } from "../../utils/carrierSearch";

// ============================================================
// PESTAÑA TRANSPORTISTAS
// ============================================================

const TYPES = [
  { value: "all", label: "Todos" },
  { value: "own", label: "🏠 Propios" },
  { value: "contracted", label: "🚚 Contratados" },
];

export function CarriersTab({ onViewTrips }) {
  const toast = useToast();
  const copyBank = useCopyCarrierBank();
  const { carriers, addCarrier, updateCarrier, softDeleteCarrier, restoreCarrier } = useCarriers();
  const [edit, setEdit] = useState(null); // null | "new" | carrier
  // El transportista al que se le está cargando la cuenta, desde su tarjeta.
  const [bankCarrier, setBankCarrier] = useState(null);
  const [summaryCarrier, setSummaryCarrier] = useState(null);
  const [showInactive, setShowInactive] = useState(false);
  // Lo escrito en el buscador, el filtro por tipo (all/own/contracted) y el
  // orden de la grilla.
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sortBy, setSortBy] = useState("owed_desc");

  // Métricas por transportista: cantidad de resúmenes pendientes, total
  // adeudado (suma de resúmenes pendientes + vueltas sueltas pendientes) y
  // total de vueltas pendientes (sueltas, sin resumen asignado).
  const [pendingPayments, setPendingPayments] = useState([]);
  // Todas las vueltas pendientes: las sueltas alimentan las métricas y las sin
  // precio, el botón "Vueltas sin precio".
  const [allPendingTrips, setAllPendingTrips] = useState([]);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [showUnpriced, setShowUnpriced] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setMetricsLoading(true);
      const { error: err } = await attempt(async () => {
        const [payments, trips] = await Promise.all([
          paymentsService.listAll(),
          tripsService.listPending(),
        ]);
        if (cancelled) return;
        setPendingPayments(payments.filter((p) => p.status === "pending"));
        setAllPendingTrips(trips);
      });
      if (err && !cancelled) toast.error("No se pudieron cargar las métricas de transportistas: " + errorText(err));
      if (!cancelled) setMetricsLoading(false);
    })();
    return () => { cancelled = true; };
  }, [toast, reloadKey]);

  const pendingTrips = useMemo(() => allPendingTrips.filter((t) => !t.paymentId), [allPendingTrips]);
  const unpricedGroups = useMemo(() => unpricedTripsByCarrier(allPendingTrips, carriers), [allPendingTrips, carriers]);
  const unpricedCount = unpricedGroups.reduce((s, g) => s + g.trips.length, 0);

  const metricsByCarrier = useMemo(() => {
    const map = new Map();
    const ensure = (cid) => {
      if (!map.has(cid)) {
        map.set(cid, { pendingPaymentCount: 0, pendingPaymentTotal: 0, pendingTripCount: 0, pendingTripTotal: 0 });
      }
      return map.get(cid);
    };
    // Lo que falta de cada resumen: su total menos lo abonado, igual que el
    // balance de quincenas.
    for (const p of pendingPayments) {
      const e = ensure(p.carrierId);
      e.pendingPaymentCount += 1;
      e.pendingPaymentTotal += paymentSplit(p).pending;
    }
    for (const t of pendingTrips) {
      const e = ensure(t.carrierId);
      e.pendingTripCount += 1;
      e.pendingTripTotal += Number(t.amount) || 0;
    }
    return map;
  }, [pendingPayments, pendingTrips]);

  const totalsAll = useMemo(() => {
    let owed = 0, resumenes = 0, vueltas = 0, debtors = 0;
    for (const [, m] of metricsByCarrier) {
      const sum = m.pendingPaymentTotal + m.pendingTripTotal;
      owed += sum;
      resumenes += m.pendingPaymentCount;
      vueltas += m.pendingTripCount;
      if (sum > 0) debtors += 1;
    }
    return { owed, resumenes, vueltas, debtors };
  }, [metricsByCarrier]);

  // Los que la grilla puede mostrar, y cuántos hay de cada tipo: los chips
  // cuentan sobre esta base, así que sumados dan los que se ven.
  const base = useMemo(
    () => (showInactive ? carriers : carriers.filter((c) => c.active !== false)),
    [carriers, showInactive],
  );
  const counts = useMemo(
    () => ({
      all: base.length,
      own: base.filter((c) => c.type === "own").length,
      contracted: base.filter((c) => (c.type || "contracted") === "contracted").length,
    }),
    [base],
  );

  // Los que pasan el filtro por tipo, antes de buscar: es contra ellos que el
  // buscador dice cuántos encontró.
  const filtered = useMemo(
    () => (typeFilter === "all" ? base : base.filter((c) => (c.type || "contracted") === typeFilter)),
    [base, typeFilter],
  );

  const visible = useMemo(() => {
    const list = filterCarriers(filtered, query);
    const owedOf = (c) => {
      const m = metricsByCarrier.get(c.id);
      return m ? (m.pendingPaymentTotal + m.pendingTripTotal) : 0;
    };
    const arr = [...list];
    arr.sort((a, b) => {
      switch (sortBy) {
        case "owed_desc":
          return owedOf(b) - owedOf(a);
        case "alpha":
          return String(a.alias || "").localeCompare(String(b.alias || ""), "es");
        case "type": {
          const byType = String(a.type || "contracted").localeCompare(String(b.type || "contracted"));
          if (byType !== 0) return byType;
          return String(a.alias || "").localeCompare(String(b.alias || ""), "es");
        }
        default:
          return 0;
      }
    });
    return arr;
  }, [filtered, query, sortBy, metricsByCarrier]);

  const handleSave = async (data) => {
    if (edit && edit !== "new") {
      await updateCarrier(edit.id, data);
    } else {
      await addCarrier(data);
    }
    setEdit(null);
  };

  return (
    <div>
      {/* Lo que se debe en total, y de dónde sale */}
      {!metricsLoading && totalsAll.owed > 0 && (
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {/* En el teléfono el monto va en su propia línea: en un tercio del ancho no entra */}
          <div
            className="col-span-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 sm:col-span-1"
            title="La suma de los resúmenes pendientes y de las vueltas sueltas de todos"
          >
            <div className="text-[10px] tracking-wide text-[var(--color-muted)] uppercase">Adeudado total</div>
            <div className="text-sm font-semibold tabular-nums text-[var(--color-warning)]">
              {fmtCurrency(totalsAll.owed)}
            </div>
            <div className="text-[10px] tabular-nums text-[var(--color-muted)]">
              a {totalsAll.debtors} transportista{totalsAll.debtors === 1 ? "" : "s"}
            </div>
          </div>
          <div
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5"
            title="Resúmenes de transporte sin pagar, con la antigüedad que tengan"
          >
            <div className="text-[10px] tracking-wide text-[var(--color-muted)] uppercase">Resúmenes</div>
            <div className="text-sm font-semibold tabular-nums">{totalsAll.resumenes}</div>
            <div className="text-[10px] text-[var(--color-muted)]">pendientes</div>
          </div>
          <div
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5"
            title="Vueltas pendientes que todavía no entraron a ningún resumen"
          >
            <div className="text-[10px] tracking-wide text-[var(--color-muted)] uppercase">Vueltas</div>
            <div className="text-sm font-semibold tabular-nums">{totalsAll.vueltas}</div>
            <div className="text-[10px] text-[var(--color-muted)]">sueltas</div>
          </div>
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            placeholder="Buscar transportista, vehículo o patente…"
            aria-label="Buscar transportistas"
            className="min-h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)] sm:w-72"
          />
          <div className="inline-flex overflow-hidden rounded-md border border-[var(--color-border)] text-xs">
            {TYPES.map((tp, i) => (
              <button
                key={tp.value}
                onClick={() => setTypeFilter(tp.value)}
                className={`min-h-8 px-2.5 py-1 whitespace-nowrap ${i > 0 ? "border-l border-[var(--color-border)]" : ""} ${
                  typeFilter === tp.value
                    ? "bg-[var(--color-accent)] text-[var(--color-accent-fg)]"
                    : "bg-[var(--color-surface)] hover:bg-[var(--color-accent-soft)]"
                }`}
              >
                {tp.label} ({counts[tp.value]})
              </button>
            ))}
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="min-h-8 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-xs outline-none focus:border-[var(--color-accent)]"
            title="Ordenar por"
            aria-label="Ordenar por"
          >
            <option value="owed_desc">Mayor adeudado</option>
            <option value="alpha">Alfabético</option>
            <option value="type">Por tipo</option>
          </select>
          <label className="flex items-center gap-1 text-xs text-[var(--color-muted)]">
            <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
            Mostrar inactivos
          </label>
          {query.trim() && (
            <span className="text-xs text-[var(--color-muted)]">
              {visible.length} de {filtered.length}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {unpricedCount > 0 && (
            <button
              onClick={() => setShowUnpriced(true)}
              className="rounded-md border border-[var(--color-warning)] bg-[var(--color-warning-soft)] px-3 py-1.5 text-sm font-medium text-[var(--color-warning)] hover:opacity-90"
              title="Vueltas pendientes de transportistas contratados que todavía no tienen tarifa"
            >
              ⚠ Vueltas sin precio ({unpricedCount})
            </button>
          )}
          <button
            onClick={() => setEdit("new")}
            className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)]"
          >
            + Transportista
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-md border border-dashed border-[var(--color-border)] py-8 text-center text-sm text-[var(--color-muted)]">
          {query.trim() ? "Nadie calza con lo que buscas" : "Sin transportistas"}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {visible.map((c) => (
            <CarrierCard
              key={c.id}
              carrier={c}
              metrics={metricsByCarrier.get(c.id)}
              onOpenSummary={setSummaryCarrier}
              onEdit={setEdit}
              onBank={setBankCarrier}
              onViewTrips={onViewTrips}
              onCopyBank={copyBank}
              onDeactivate={softDeleteCarrier}
              onRestore={restoreCarrier}
            />
          ))}
        </div>
      )}

      {bankCarrier && (
        <CarrierBankModal
          carrier={bankCarrier}
          onClose={() => setBankCarrier(null)}
          onSaved={() => setBankCarrier(null)}
        />
      )}
      <CarrierEditModal open={!!edit} carrier={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSave={handleSave} />
      {summaryCarrier && <CarrierSummaryModal carrier={summaryCarrier} onClose={() => setSummaryCarrier(null)} />}
      {showUnpriced && (
        <UnpricedTripsModal
          groups={unpricedGroups}
          onClose={() => setShowUnpriced(false)}
          onSaved={() => {
            setShowUnpriced(false);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
