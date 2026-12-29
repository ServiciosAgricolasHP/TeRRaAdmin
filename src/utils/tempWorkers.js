// Los trabajadores temporales frente a lo que paga una nómina. Un temporal es
// alguien que está trabajando y cuyo RUT todavía no llega: su ficha lleva
// `isTemp` y un id `TEMP-*` en lugar de un RUT, y sus jornadas no entran a
// ninguna nómina hasta que se le asigna el RUT real, así que su producción
// queda sin pagar.
import { workdayPayAmount } from "./payroll";
import { inChosenCycles } from "./payrollItem";
import { isTempRut } from "./workerRut";

const NO_CHOSEN = new Map();

// El nombre y el tipo de cada labor de los ciclos, por `cycleId|laborId`, y el
// nombre con que cada RUT temporal está en ellas.
function cycleIndex(cycles) {
  const labors = new Map();
  const names = new Map();
  for (const cycle of cycles || []) {
    for (const labor of cycle?.labors || []) {
      labors.set(`${cycle.id}|${labor.id}`, {
        type: labor.type || "",
        label: [labor.name || "Labor", cycle.label].filter(Boolean).join(" · "),
      });
      for (const w of labor?.workers || []) {
        if (w?.rut && isTempRut(w.rut) && w.name) names.set(w.rut, w.name);
      }
    }
  }
  return { labors, names };
}

// Los temporales con jornadas sin nómina en los ciclos y labores que la nómina
// paga (`chosen`: Map(cycleId → laborIds), con la convención de
// `inChosenCycles`). Devuelve `{ workers, total }`: una entrada por temporal,
// de mayor a menor monto, con lo que pagaría cada labor suya, y lo que suman
// todos. Cada `dates` son las fechas distintas, ordenadas, así el piso y la
// producción del mismo día cuentan un día.
export function pendingTempWorkers({ workdays = [], chosen = NO_CHOSEN, cycles = [] } = {}) {
  const { labors, names } = cycleIndex(cycles);
  const byRut = new Map();
  for (const wd of workdays || []) {
    if (!isTempRut(wd?.workerRut) || wd.payrollId) continue;
    if (!inChosenCycles(wd, chosen)) continue;
    const key = `${wd.cycleId}|${wd.laborId}`;
    const info = labors.get(key) || { type: "", label: "Labor" };
    const amount = workdayPayAmount(wd, info.type);
    if (!byRut.has(wd.workerRut)) {
      byRut.set(wd.workerRut, { rut: wd.workerRut, name: names.get(wd.workerRut) || "", amount: 0, dates: new Set(), labors: new Map() });
    }
    const temp = byRut.get(wd.workerRut);
    temp.amount += amount;
    if (wd.date) temp.dates.add(wd.date);
    if (!temp.labors.has(key)) {
      temp.labors.set(key, { cycleId: wd.cycleId, laborId: wd.laborId, label: info.label, amount: 0, dates: new Set() });
    }
    const labor = temp.labors.get(key);
    labor.amount += amount;
    if (wd.date) labor.dates.add(wd.date);
  }
  const workers = [...byRut.values()]
    .map((t) => ({
      rut: t.rut,
      name: t.name,
      amount: t.amount,
      dates: [...t.dates].sort(),
      labors: [...t.labors.values()]
        .map((l) => ({ cycleId: l.cycleId, laborId: l.laborId, label: l.label, amount: l.amount, dates: [...l.dates].sort() }))
        .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label, "es", { sensitivity: "base" })),
    }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, "es", { sensitivity: "base" }));
  return { workers, total: workers.reduce((s, t) => s + t.amount, 0) };
}
