import { normalizeRut } from "./rutUtils";

// Un trabajador temporal: alguien que está trabajando y cuyo RUT todavía no
// llega. Su ficha lleva `isTemp` y, en lugar de un RUT, un id `TEMP-*` que no
// es un RUT ni lo parece: ese prefijo es lo que la separa de cualquier otra
// ficha, y lo miran la nómina y la grilla del ciclo.
export const isTempRut = (rut) => String(rut || "").startsWith("TEMP-");

// Una ficha que todavía espera su RUT.
export const isTempWorker = (worker) => !!worker?.isTemp && isTempRut(worker?.id || worker?.rut);

// El id de una ficha temporal.
export const newTempRut = () => `TEMP-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

// Los temporales que nombran las labores de los ciclos y todavía no tienen
// ficha: los de antes de que cada uno naciera con la suya. Devuelve una entrada
// por rut `TEMP-*`, ordenada por rut, con el nombre y el líder que guarda su
// entrada de la labor; un rut que está en varias labores queda una sola vez,
// con el primer nombre y el primer líder que traiga.
export function tempWorkersMissingFicha(cycles, workers) {
  const known = new Set((workers || []).filter((w) => w?.id).map((w) => w.id));
  const byRut = new Map();
  for (const cycle of cycles || []) {
    for (const labor of cycle?.labors || []) {
      for (const w of labor?.workers || []) {
        const rut = w?.rut || "";
        if (!isTempRut(rut) || known.has(rut)) continue;
        const found = byRut.get(rut);
        if (!found) {
          byRut.set(rut, { rut, name: w.name || "", groupLeader: String(w.groupLeader || "") });
          continue;
        }
        if (!found.name && w.name) found.name = w.name;
        if (!found.groupLeader && w.groupLeader) found.groupLeader = String(w.groupLeader);
      }
    }
  }
  return [...byRut.values()].sort((a, b) => a.rut.localeCompare(b.rut));
}

// La ficha de cada rut con que puede figurar en otro documento: su id, el
// vigente (`rut`) y los anteriores (`rutHistory`), con y sin puntos. Primero
// los id, después los RUT vigentes y al final los anteriores: el RUT vigente
// de una ficha manda sobre uno que otra tuvo antes.
function indexByRut(workers) {
  const list = (workers || []).filter((w) => w?.id);
  const byKey = new Map();
  const setKey = (k, w) => {
    if (!k) return;
    if (!byKey.has(k)) byKey.set(k, w);
    const n = normalizeRut(k);
    if (n && !byKey.has(n)) byKey.set(n, w);
  };
  for (const w of list) setKey(w.id, w);
  for (const w of list) setKey(w.rut, w);
  for (const w of list) for (const k of w.rutHistory || []) setKey(k, w);
  return byKey;
}

// Un valor de cada ficha, buscable por cualquiera de sus rut (`indexByRut`):
// lo que necesita quien recibe el rut que guardó otro documento y no el id.
// `valueOf` devuelve el valor de una ficha; la que da uno vacío queda fuera,
// así `has` dice si el valor está.
export function workerRutIndex(workers, valueOf) {
  const out = new Map();
  for (const [key, worker] of indexByRut(workers)) {
    const value = valueOf(worker);
    if (value) out.set(key, value);
  }
  return out;
}

// Rut vigente de un trabajador a partir de lo que guardó otro documento.
//
// Un item de nómina, un workday o una entrada de labor guardan el rut que el
// trabajador tenía al crearse, que es el id de su ficha. Si después se corrigió
// (cédula provisoria → definitiva), el vigente está en `worker.rut`. Es para
// mostrar: las claves que cruzan documentos siguen siendo las guardadas.
//
// Devuelve `(storedRut, workerId?) => rut`. Sin ficha, devuelve el guardado.
export function currentRutResolver(workers) {
  const byKey = indexByRut(workers);
  return (storedRut, workerId) => {
    const k = workerId || storedRut;
    const w = byKey.get(k) ?? byKey.get(normalizeRut(k));
    return (w ? w.rut || w.id : storedRut) ?? "";
  };
}

// Id de la ficha a partir de lo que guardó una jornada: su `workerId` o, en
// las antiguas que no lo tienen, el rut guardado, que puede ser el id, el rut
// vigente o uno anterior (`rutHistory`). Sin ficha, devuelve lo guardado.
export function workerIdResolver(workers) {
  const byKey = indexByRut(workers);
  return (wd) =>
    wd?.workerId || byKey.get(wd?.workerRut)?.id || byKey.get(normalizeRut(wd?.workerRut))?.id || wd?.workerRut || "";
}

// La ficha de un RUT sobre la lista de trabajadores, como `findWorkerByRut`
// pero sin leer: busca el RUT sin puntos entre los id, después entre los RUT
// vigentes y al final entre los anteriores (`rutHistory`). Una ficha unida a
// otra (`mergedInto`) devuelve la otra. Sin ficha, null.
export function workerByRutResolver(workers) {
  const byId = new Map((workers || []).filter((w) => w?.id).map((w) => [w.id, w]));
  const byKey = indexByRut(workers);
  return (rut) => {
    const found = byKey.get(normalizeRut(rut)) || byKey.get(rut);
    return (found?.mergedInto && byId.get(found.mergedInto)) || found || null;
  };
}
