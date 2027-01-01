import { useState } from "react";
import { fmtCurrency } from "../../../utils/format";

// El panel para sumar transportistas a la nómina, uno por uno: va arriba de las
// filas y siempre a la vista, con los que deben algo y todavía no están, del
// que más debe al que menos. Cada uno dice cuánto debe, en cuántos resúmenes y
// si tiene cuenta para transferirle, que es lo que se mira al elegirlo.
//
// Un clic lo baja a la nómina y lo saca de la lista, así se suman varios
// seguidos; el panel se va cuando no queda nadie por agregar.
//
// El buscador aparece recién cuando la lista no se abarca de una ojeada.

const NONE = [];
const SEARCH_FROM = 7;

const summaryText = (n) => `${n} resumen${n === 1 ? "" : "es"}`;

export function AddCarrierPicker({ candidates = NONE, onAdd }) {
  const [query, setQuery] = useState("");

  const text = query.trim().toLowerCase();
  const shown = text ? candidates.filter((c) => `${c.alias} ${c.name}`.toLowerCase().includes(text)) : candidates;

  if (candidates.length === 0) return null;

  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] p-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1">
        <span className="text-xs font-medium">➕ Agregar transportista</span>
        <span className="text-xs text-[var(--color-muted)]">
          {candidates.length} con deuda{candidates.length === 1 ? "" : " sin agregar"}
        </span>
        {candidates.length >= SEARCH_FROM && (
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="🔍 Buscar transportista…"
            className="ml-auto min-h-8 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-sm sm:w-52"
          />
        )}
      </div>

      {shown.length === 0 ? (
        <div className="px-1 py-3 text-center text-xs text-[var(--color-muted)]">Nadie con deuda con ese nombre.</div>
      ) : (
        <ul className="mt-1 max-h-44 space-y-0.5 overflow-y-auto">
          {shown.map((c) => (
            <li key={c.carrierId}>
              <button
                type="button"
                onClick={() => {
                  onAdd(c.carrierId);
                  setQuery("");
                }}
                title={`Sumar a ${c.alias} con toda su deuda`}
                className="flex min-h-8 w-full items-center gap-2 rounded-md px-2 py-1 text-left text-sm hover:bg-[var(--color-accent-soft)]"
              >
                <span className="shrink-0 font-medium text-[var(--color-accent)]">+</span>
                <span className="min-w-0 flex-1 truncate font-medium">{c.alias}</span>
                {!c.hasAccount && <span className="shrink-0 text-[11px] text-[var(--color-warning)]">⚠ sin cuenta</span>}
                <span className="shrink-0 text-xs text-[var(--color-muted)]">{summaryText(c.summaryCount)}</span>
                <span className="shrink-0 tabular-nums">{fmtCurrency(c.debt)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
