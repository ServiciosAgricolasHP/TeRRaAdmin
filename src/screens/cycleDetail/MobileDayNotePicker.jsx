import { useCycleDetail } from "./CycleDetailContext";
import { dmyOf } from "../../utils/dates";

// En el teléfono, la lista de trabajadores no tiene el encabezado de los
// días: la anotación de un día de la labor, con sus fotos y documentos, se
// abre eligiendo el día acá. Los días van del más nuevo al más viejo, con 📝
// si tienen anotación y 📎 con cuántos adjuntos.
export function MobileDayNotePicker() {
  const { days, filesForDay, noteForDay, openDayNote } = useCycleDetail();
  const label = (d) => {
    const files = filesForDay(d).length;
    const marks = [noteForDay(d) ? "📝" : "", files ? `📎 ${files}` : ""].filter(Boolean).join(" ");
    return marks ? `${dmyOf(d)}  ${marks}` : dmyOf(d);
  };
  return (
    <select
      value=""
      aria-label="Anotación de un día"
      onChange={(e) => e.target.value && openDayNote(e.target.value)}
      className="min-h-8 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-2 py-1.5 text-xs"
    >
      <option value="">📝 Anotación de un día…</option>
      {[...days].reverse().map((d) => (
        <option key={d} value={d}>
          {label(d)}
        </option>
      ))}
    </select>
  );
}
