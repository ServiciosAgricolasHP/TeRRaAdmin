// Los adjuntos de las anotaciones del día de un ciclo (`cycle.attachments`,
// cada uno con `laborId` y `date`), para verlos todos juntos: del día más
// viejo al más nuevo, y en cada día por el orden de las labores y por cuándo
// se subieron. Cada uno lleva `laborName`, `groupKey` y `groupLabel` (el día),
// `context` (labor y día, lo que muestra el visor) y `caption` (labor, día y
// nombre, para imprimirlo).
import { dmyOf } from "./dates";

const NONE = [];

export function cycleFiles(attachments, labors) {
  const order = new Map((labors || NONE).map((l, i) => [l.id, i]));
  const names = new Map((labors || NONE).map((l) => [l.id, l.name || ""]));
  return [...(attachments || NONE)]
    .sort(
      (a, b) =>
        String(a.date || "").localeCompare(String(b.date || "")) ||
        (order.get(a.laborId) ?? order.size) - (order.get(b.laborId) ?? order.size) ||
        String(a.uploadedAt || "").localeCompare(String(b.uploadedAt || "")),
    )
    .map((a) => {
      const labor = names.get(a.laborId) || "Labor eliminada";
      const day = dmyOf(a.date);
      return {
        ...a,
        laborName: labor,
        groupKey: a.date || "",
        groupLabel: day || "Sin día",
        context: [labor, day].filter(Boolean).join(" · "),
        caption: [labor, day, a.name].filter(Boolean).join(" · "),
      };
    });
}
