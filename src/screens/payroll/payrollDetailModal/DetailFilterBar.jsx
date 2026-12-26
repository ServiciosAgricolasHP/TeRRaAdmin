import { FilterChips, FilterToken } from "../FilterChips";
import { fmtCurrency } from "../../../utils/format";
import { workerSearchInput } from "../../../utils/workerSearch";
import { useIsMobile } from "../../../hooks/useIsMobile";

const PAYMENT_OPTIONS = [
  { v: "all", l: "Todos" },
  { v: "bank", l: "🏦 Banco" },
  { v: "cash", l: "💵 Efectivo" },
];
const VIEW_OPTIONS = [
  { v: "method", l: "Por pago", t: "Banco y efectivo por separado, y adentro cada grupo" },
  { v: "group", l: "👥 Por grupo", t: "Cada grupo con su transferencia y su efectivo" },
];
const PAYMENT_LABEL = { bank: "🏦 Banco", cash: "💵 Efectivo" };

// Un grupo de botones donde solo uno queda elegido.
function SegmentedGroup({ label, options, value, onChange, className = "" }) {
  return (
    <div className={`inline-flex rounded-lg bg-[var(--color-surface-2)] p-0.5 text-xs ${className}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          aria-pressed={value === o.v}
          title={o.t}
          className={`min-h-8 rounded-md px-2.5 py-1 md:min-h-7 ${
            value === o.v
              ? "bg-[var(--color-surface)] font-medium text-[var(--color-text)] shadow-sm"
              : "text-[var(--color-muted)] hover:text-[var(--color-text)]"
          }`}
        >
          {o.l}
        </button>
      ))}
    </div>
  );
}

// Los filtros de los trabajadores, sobre las listas de banco y efectivo: la
// búsqueda por RUT, nombre o líder, el medio de pago y, en un panel, Grupo y
// Ciclo; lo que esté activo se ve igual, como etiquetas que se quitan con ✕.
// Al lado, cómo se agrupan las listas (`groupsView`).
//
// Queda pegada al ras del encabezado del detalle mientras se recorren las
// listas: su `top` sube lo que el cuerpo tiene de relleno (12 px, y 16 px
// desde `sm`), porque el navegador la detiene donde empieza el contenido y por
// ese relleno se vería pasar la lista.
//
// En el teléfono la barra es una sola fila —la búsqueda y "Filtros"— y el
// medio de pago y la agrupación van dentro del panel: con todo a la vista, la
// barra se come un tercio de la pantalla.
export function DetailFilterBar({ cycleDetails, displayCycleLabel, filters, items, groupsView, onGroupsView }) {
  const isMobile = useIsMobile();
  const { activeCycleFilter, activeLeaderFilter, allLeaders, clearFilters, filteredItems, hasActiveFilter, moreFilterCount, paymentMethod, search, setCycleFilter, setLeaderFilter, setPaymentMethod, setSearch, setShowFilters, showFilters, toggleSetItem } = filters;
  return (
    <div className="sticky -top-3 z-10 -mx-3 border-y border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 sm:-top-4 sm:-mx-5 sm:px-5 sm:py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[8rem] flex-1 sm:min-w-[220px]">
          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-[var(--color-muted)]">🔍</span>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(workerSearchInput(e.target.value))}
            placeholder={isMobile ? "Buscar persona o líder" : "Buscar por RUT, nombre o líder"}
            className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] py-1.5 pl-8 pr-2.5 text-sm outline-none focus:border-[var(--color-accent)] focus:bg-[var(--color-surface)]"
          />
        </div>
        {!isMobile && (
          <>
            <SegmentedGroup label="Medio de pago" options={PAYMENT_OPTIONS} value={paymentMethod} onChange={setPaymentMethod} />
            <SegmentedGroup label="Agrupar" options={VIEW_OPTIONS} value={groupsView} onChange={onGroupsView} />
          </>
        )}
        {(isMobile || allLeaders.length > 1 || cycleDetails.length > 1) && (
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className={`min-h-8 rounded-lg border px-2.5 py-1 text-xs ${
              showFilters || moreFilterCount > 0
                ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]"
                : "border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]"
            }`}
          >
            Filtros{moreFilterCount > 0 ? ` (${moreFilterCount})` : ""} {showFilters ? "▴" : "▾"}
          </button>
        )}
        <span className="ml-auto flex items-center gap-2 text-xs tabular-nums text-[var(--color-muted)]">
          <span>
            {hasActiveFilter ? `${filteredItems.length} de ${items.length}` : items.length} trabajador{items.length === 1 ? "" : "es"}
            {hasActiveFilter && (
              <>
                {" · "}
                <b className="text-[var(--color-text)]">{fmtCurrency(filteredItems.reduce((s, x) => s + (Number(x.amount) || 0), 0))}</b>
              </>
            )}
          </span>
          {hasActiveFilter && (
            <button type="button" onClick={clearFilters} className="min-h-8 px-1 hover:text-[var(--color-danger)] md:min-h-0 md:px-0">
              Limpiar
            </button>
          )}
        </span>
      </div>
      {!showFilters && (moreFilterCount > 0 || (isMobile && paymentMethod !== "all")) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          {isMobile && paymentMethod !== "all" && (
            <FilterToken label={PAYMENT_LABEL[paymentMethod]} onRemove={() => setPaymentMethod("all")} />
          )}
          {[...activeLeaderFilter].map((l) => (
            <FilterToken key={`g_${l}`} label={`Grupo: ${l}`} onRemove={() => toggleSetItem(setLeaderFilter, l)} />
          ))}
          {cycleDetails
            .filter((c) => activeCycleFilter.has(c.id))
            .map((c) => (
              <FilterToken key={`c_${c.id}`} label={displayCycleLabel(c)} onRemove={() => toggleSetItem(setCycleFilter, c.id)} />
            ))}
        </div>
      )}
      {showFilters && (
        <div className="mt-2 space-y-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] p-2.5">
          {isMobile && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-16 shrink-0 text-[11px] uppercase tracking-wide text-[var(--color-muted)]">Pago</span>
                <SegmentedGroup label="Medio de pago" options={PAYMENT_OPTIONS} value={paymentMethod} onChange={setPaymentMethod} className="bg-[var(--color-surface)]" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-16 shrink-0 text-[11px] uppercase tracking-wide text-[var(--color-muted)]">Ver</span>
                <SegmentedGroup label="Agrupar" options={VIEW_OPTIONS} value={groupsView} onChange={onGroupsView} className="bg-[var(--color-surface)]" />
              </div>
            </>
          )}
          {allLeaders.length > 1 && (
            <FilterChips
              label="Grupo"
              options={allLeaders.map((g) => ({ id: g.leader, label: g.leader, count: g.count }))}
              active={activeLeaderFilter}
              onToggle={(id) => toggleSetItem(setLeaderFilter, id)}
            />
          )}
          {cycleDetails.length > 1 && (
            <FilterChips
              label="Ciclo"
              options={cycleDetails.map((c) => ({
                id: c.id,
                label: displayCycleLabel(c),
                title: c.faenaName ? `${c.faenaName}${c.subfaenaName ? " / " + c.subfaenaName : ""}` : c.label,
              }))}
              active={activeCycleFilter}
              onToggle={(id) => toggleSetItem(setCycleFilter, id)}
            />
          )}
        </div>
      )}
    </div>
  );
}
