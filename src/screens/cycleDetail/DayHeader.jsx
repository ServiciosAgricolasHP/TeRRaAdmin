import { useGridCells } from "./GridCellsContext";

// Encabezado de las columnas (o del grupo de columnas) de un día: la fecha, un
// 📝 que se resalta si el día tiene anotación y un 📎 si tiene fotos o
// documentos (`files`, cuántos). Un click abre el modal de la anotación
// (`openDayNote`, de GridCellsContext) y el tooltip muestra su texto y
// cuántos adjuntos tiene.
export function DayHeader(props) {
  const { actionsRef } = useGridCells();
  const { date, note, files = 0, displayName } = props;
  const hasNote = !!String(note || "").trim();
  const filesLabel = files > 0 ? `📎 ${files} ${files === 1 ? "adjunto" : "adjuntos"}` : "";
  const title = [hasNote ? note : "", filesLabel].filter(Boolean).join("\n") || "Agregar anotación del día";
  return (
    <span
      onClick={(e) => { e.stopPropagation(); actionsRef.current.openDayNote(date); }}
      title={title}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        cursor: "pointer",
        width: "100%",
        height: "100%",
        userSelect: "none",
        padding: "0 4px",
      }}
    >
      <span>{displayName || date}</span>
      <span style={{
        fontSize: 12,
        color: hasNote ? "var(--color-accent)" : "var(--color-muted)",
        opacity: hasNote ? 1 : 0.55,
      }}>📝</span>
      {files > 0 && <span style={{ fontSize: 12, color: "var(--color-accent)" }}>📎</span>}
    </span>
  );
}
