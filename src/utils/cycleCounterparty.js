// La contraparte que cobra un ciclo: la empresa de la faena a la que se le
// factura el resumen en modo Cobrar. Se guarda por ciclo
// (`cycleSummaries/{cycleId}.cobrar.counterpartyRut`); un ciclo que todavía no
// tiene la suya la hereda del ciclo anterior de la misma subfaena, y si no, de
// la subfaena o de la primera contraparte de la faena.
import { counterpartiesOf, subjobCounterparty } from "./jobCounterparties";
import { formatRutForDisplay, normalizeRut } from "./rutUtils";
import { millisOf } from "./syncedList";

// Lo que guarda el ciclo cuando se elige "No mostrar": una contraparte
// elegida, pero vacía. Es distinto de no haber elegido ninguna (`undefined`).
export const NO_COUNTERPARTY = "";

// Si hace falta mirar el ciclo anterior para saber cuál cobra este: solo
// cuando el ciclo no tiene la suya elegida y la faena tiene más de una
// contraparte, que es cuando hay algo que elegir.
export function needsPreviousCounterparty(job, saved) {
  return saved == null && counterpartiesOf(job).length > 1;
}

// El ciclo anterior de la misma subfaena: el más nuevo de los que se crearon
// antes que este. Sin `createdAt` propio, el más nuevo de los demás; uno que
// todavía no tiene la hora del servidor cuenta como el más viejo.
export function previousCycleId(cycles, cycle) {
  if (!cycle?.id) return "";
  const own = cycle.createdAt ? millisOf(cycle.createdAt) : Infinity;
  let best = null;
  let bestAt = -Infinity;
  for (const c of cycles || []) {
    if (c.id === cycle.id) continue;
    if (c.faenaId !== cycle.faenaId || c.subfaenaId !== cycle.subfaenaId) continue;
    const at = c.createdAt ? millisOf(c.createdAt) : 0;
    if (at >= own || at <= bestAt) continue;
    best = c.id;
    bestAt = at;
  }
  return best || "";
}

// El RUT que cobra el ciclo, en orden: el que eligió el ciclo, el del ciclo
// anterior, el de la subfaena y la primera contraparte de la faena. "" = el
// resumen no muestra contraparte.
export function cycleCounterpartyRut({ saved, previousSaved, job, subjob }) {
  if (saved != null) return normalizeRut(saved);
  if (previousSaved != null) return normalizeRut(previousSaved);
  const ofSubjob = subjobCounterparty(subjob, job);
  if (ofSubjob) return ofSubjob.rut;
  return counterpartiesOf(job)[0]?.rut || NO_COUNTERPARTY;
}

// La contraparte que muestra el resumen, o `null` si no muestra ninguna. Un
// RUT que ya no está entre las contrapartes de la faena va sin razón social
// (`inJob: false`), igual que en la subfaena.
export function cycleCounterparty(rut, job) {
  const value = normalizeRut(rut);
  if (!value) return null;
  const found = counterpartiesOf(job).find((c) => c.rut === value);
  return { rut: value, name: found?.name || "", shownRut: formatRutForDisplay(value), inJob: !!found };
}

// La línea del encabezado del resumen: la razón social y el RUT con puntos.
export function counterpartyLine(counterparty) {
  if (!counterparty) return "";
  return [counterparty.name, counterparty.shownRut].filter(Boolean).join(" · ");
}
