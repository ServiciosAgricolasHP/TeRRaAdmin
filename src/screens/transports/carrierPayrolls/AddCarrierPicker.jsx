import { useState } from "react";
import { fmtCurrency } from "../../../utils/format";

// El selector para sumar transportistas a la nómina, uno por uno: los que
// deben algo y todavía no están, del que más debe al que menos. Cada uno dice
// cuánto debe, en cuántos resúmenes y si tiene cuenta para transferirle, que es
// lo que se mira al elegirlo.
//
// Queda abierto después de sumar uno, con el buscador limpio: así se agregan
// varios seguidos sin volver a abrirlo.

const NONE = [];

const summaryText = (n) => `${n} resumen${n === 1 ? "" : "es"}`;

export function AddCarrierPicker({ candidates = NONE, onAdd }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const text = query.trim().toLowerCase();
  const shown = text ? candidates.filter((c) => `${c.alias} ${c.name}`.toLowerCase().includes(text)) : candidates;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={candidates.length === 0}
        title={candidates.length === 0 ? "Ya están todos los que deben algo" : "Sumar un transportista a la nómina"}
        className="min-h-8 w-full rounded-lg border border-dashed border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] disabled:opacity-50 disabled:hover:border-[var(--color-border)] disabled:hover:text-[var(--color-muted)]"
      >
        {candidates.length === 0
          ? "✓ Ya están todos los que deben algo"
          : `➕ Agregar transportista (${candidates.length} con deuda)`}
      </button>
    );
  }

  return (
    <div className="rounded-lg border border-[var(--color-accent)] bg-[var(--color-surface-2)] p-2">
      <div className="flex items-center gap-2">
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar transportista…"
          className="min-h-8 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-sm"
        />
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setQuery("");
          }}
          className="min-h-8 shrink-0 rounded-md border border-[var(--color-border)] px-2 py-1 text-xs"
        >
          Listo
        </button>
      </div>

      {shown.length === 0 ? (
        <div className="px-1 py-3 text-center text-xs text-[var(--color-muted)]">
          {candidates.length === 0 ? "Ya están todos los que deben algo." : "Nadie con deuda con ese nombre."}
        </div>
      ) : (
        <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
          {shown.map((c) => (
            <li key={c.carrierId}>
              <button
                type="button"
                onClick={() => {
                  onAdd(c.carrierId);
                  setQuery("");
                }}
                className="flex min-h-8 w-full items-center gap-2 rounded-md px-2 py-1 text-left text-sm hover:bg-[var(--color-accent-soft)]"
              >
                <span className="min-w-0 flex-1 truncate font-medium">{c.alias}</span>
                <span className="shrink-0 text-xs text-[var(--color-muted)]">
                  {summaryText(c.summaryCount)}
                  {c.hasAccount ? "" : " · ⚠ sin cuenta"}
                </span>
                <span className="shrink-0 tabular-nums">{fmtCurrency(c.debt)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
