import { fmtShortDate } from "../../utils/format";
import { titleCase } from "../../services/transportsService";
import { sameRoute } from "../../utils/tripSuggestions";

const NONE = [];

// La marca de un campo que llegó con una sugerencia: de dónde salió y el botón
// que lo deja en blanco. Se va apenas se escribe en el campo.
export function SuggestionHint({ children, onClear }) {
  return (
    <p className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-[var(--color-accent)]">
      <span>↳ {children}</span>
      {onClear && (
        <button
          type="button"
          onClick={onClear}
          className="rounded px-1 underline decoration-dotted underline-offset-2 hover:bg-[var(--color-accent-soft)]"
        >
          Limpiar
        </button>
      )}
    </p>
  );
}

// Los recorridos que ya usó la subfaena, para poner uno de un toque. El que
// está puesto en el formulario queda marcado.
export function RouteChips({ routes = NONE, current, onPick }) {
  // Con un solo recorrido ya puesto en el formulario no hay nada que elegir.
  if (routes.length === 0 || (routes.length === 1 && sameRoute(routes[0], current))) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] text-[var(--color-muted)]">Recorridos de la subfaena:</span>
      {routes.map((route) => {
        const active = sameRoute(route, current);
        return (
          <button
            key={`${route.lugar}→${route.destino}`}
            type="button"
            onClick={() => onPick(route)}
            title={`Usado por última vez el ${fmtShortDate(route.date) || route.date}`}
            className={`min-h-[32px] rounded-full border px-2.5 py-1 text-xs transition-colors ${
              active
                ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] font-medium text-[var(--color-accent)]"
                : "border-[var(--color-border)] text-[var(--color-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
            }`}
          >
            {titleCase(route.lugar) || "—"} → {titleCase(route.destino) || "—"}
            <span className="ml-1 opacity-70">· {fmtShortDate(route.date)}</span>
          </button>
        );
      })}
    </div>
  );
}
