import { useCycleDetail } from "./CycleDetailContext";

// Aviso de los días con jornadas que el ciclo no lista: su producción queda
// fuera de la grilla, del resumen y de la nómina hasta que el día vuelve.
// Pasa cuando el mismo ciclo se edita desde dos equipos a la vez. Con el ciclo
// cerrado el aviso se muestra igual, pero sin la acción: nada se escribe.
export function OrphanDaysNotice() {
  const { orphanDays, readOnly, restoreBusy, restoreDays } = useCycleDetail();
  if (!orphanDays?.length) return null;
  const one = orphanDays.length === 1;
  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-[var(--color-warning)] bg-[var(--color-warning-soft)] px-3 py-2 text-xs text-[var(--color-text)]">
      <span className="font-semibold text-[var(--color-warning)]">
        ⚠ {one ? "Hay un día con jornadas fuera del ciclo" : `Hay ${orphanDays.length} días con jornadas fuera del ciclo`}
      </span>
      <span>
        Tiene producción cargada en{" "}
        <span className="font-mono font-semibold">{orphanDays.join(", ")}</span>, y el ciclo no
        {one ? " tiene ese día" : " tiene esos días"}: no aparece en la grilla ni entra en el
        resumen ni en la nómina.
      </span>
      {!readOnly && (
        <button
          type="button"
          onClick={() => restoreDays(orphanDays)}
          disabled={restoreBusy}
          className="min-h-8 rounded-md border border-[var(--color-warning)] bg-[var(--color-surface)] px-2.5 py-1 font-medium text-[var(--color-warning)] hover:bg-[var(--color-warning-soft)] disabled:opacity-50"
        >
          {restoreBusy ? "Reponiendo…" : one ? "Reponer el día" : "Reponer los días"}
        </button>
      )}
    </div>
  );
}
