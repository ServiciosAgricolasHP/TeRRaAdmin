import { useCycleDetail } from "./CycleDetailContext";
import { laborTypeLabel } from "../../utils/laborTypes";
import { NEUTRAL_CHIP, QR_CHIP } from "./laborChips";

// Pestañas de las labores del ciclo, con el candado QR de cada una, y el
// botón para agregar una labor.
export function LaborTabs() {
  const {
    activeLabor,
    cycle,
    openCreateLabor,
    qrLockedLabors,
    readOnly,
    setActiveLaborId,
  } = useCycleDetail();
  return (
    <div className="mb-2 flex flex-wrap items-center gap-1 border-b border-[var(--color-border)]">
      {cycle.labors.map((l) => {
        const isActive = l.id === activeLabor?.id;
        const isCo = l.type === "cosecha";
        const isTr = l.type === "trato";
        const isOvertimeDay = l.type === "tratoHE";
        const tagIcon = isCo
          ? "🌾"
          : isTr
            ? "🛠"
            : isOvertimeDay
              ? "⏱"
              : l.type === "tratoEtapas"
                ? "🏕"
                : l.type === "main"
                  ? "al día"
                  : laborTypeLabel(l.type).toLowerCase();
        return (
          <button
            key={l.id}
            onClick={() => setActiveLaborId(l.id)}
            className={`relative px-4 py-1.5 text-sm transition-colors ${
              isActive ? "font-medium text-[var(--color-accent)]" : "text-[var(--color-muted)] hover:text-[var(--color-text)]"
            }`}
          >
            {l.name}
            <span className={`ml-2 rounded-full px-1.5 py-0.5 text-[10px] ${NEUTRAL_CHIP}`}>{tagIcon}</span>
            {qrLockedLabors.has(l.id) && (
              <span
                title={`Cosecha sincronizada desde los pesajes QR del prefijo ${qrLockedLabors.get(l.id).id}`}
                className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] ${QR_CHIP}`}
              >
                📱 {qrLockedLabors.get(l.id).id}
              </span>
            )}
            {isActive && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[var(--color-accent)]" />}
          </button>
        );
      })}
      <button
        onClick={openCreateLabor}
        disabled={readOnly}
        className="ml-2 rounded-md border border-dashed border-[var(--color-border)] px-3 py-1 text-xs text-[var(--color-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] disabled:opacity-40"
      >
        + Labor
      </button>
    </div>
  );
}
