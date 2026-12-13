import { normalizeRut } from "./rutUtils";

// Rut vigente de un trabajador a partir de lo que guardó otro documento.
//
// Un item de nómina, un workday o una entrada de labor guardan el rut que el
// trabajador tenía al crearse, que es el id de su ficha. Si después se corrigió
// (cédula provisoria → definitiva), el vigente está en `worker.rut`. Es para
// mostrar: las claves que cruzan documentos siguen siendo las guardadas.
//
// Devuelve `(storedRut, workerId?) => rut`. Sin ficha, devuelve el guardado.
export function currentRutResolver(workers) {
  const list = (workers || []).filter((w) => w?.id);
  const byKey = new Map();
  const setKey = (k, w) => {
    if (!k) return;
    if (!byKey.has(k)) byKey.set(k, w.rut || w.id);
    const n = normalizeRut(k);
    if (n && !byKey.has(n)) byKey.set(n, w.rut || w.id);
  };
  // Primero los id, después los RUT vigentes y al final los anteriores: el RUT
  // vigente de una ficha manda sobre uno que otra tuvo antes.
  for (const w of list) setKey(w.id, w);
  for (const w of list) setKey(w.rut, w);
  for (const w of list) for (const k of w.rutHistory || []) setKey(k, w);
  return (storedRut, workerId) => {
    const k = workerId || storedRut;
    return byKey.get(k) ?? byKey.get(normalizeRut(k)) ?? storedRut ?? "";
  };
}

// Id de la ficha a partir de lo que guardó una jornada: su `workerId` o, en
// las antiguas que no lo tienen, el rut guardado, que puede ser el id, el rut
// vigente o uno anterior (`rutHistory`). Sin ficha, devuelve lo guardado.
export function workerIdResolver(workers) {
  const list = (workers || []).filter((w) => w?.id);
  const byKey = new Map();
  const setKey = (k, w) => {
    if (!k) return;
    if (!byKey.has(k)) byKey.set(k, w.id);
    const n = normalizeRut(k);
    if (n && !byKey.has(n)) byKey.set(n, w.id);
  };
  for (const w of list) setKey(w.id, w);
  for (const w of list) setKey(w.rut, w);
  for (const w of list) for (const k of w.rutHistory || []) setKey(k, w);
  return (wd) => wd?.workerId || byKey.get(wd?.workerRut) || byKey.get(normalizeRut(wd?.workerRut)) || wd?.workerRut || "";
}

// La ficha de un RUT sobre la lista de trabajadores, como `findWorkerByRut`
// pero sin leer: busca el RUT sin puntos entre los id, después entre los RUT
// vigentes y al final entre los anteriores (`rutHistory`). Una ficha unida a
// otra (`mergedInto`) devuelve la otra. Sin ficha, null.
export function workerByRutResolver(workers) {
  const list = (workers || []).filter((w) => w?.id);
  const byId = new Map(list.map((w) => [w.id, w]));
  const byKey = new Map(byId);
  const setKey = (k, w) => {
    if (!k) return;
    if (!byKey.has(k)) byKey.set(k, w);
    const n = normalizeRut(k);
    if (n && !byKey.has(n)) byKey.set(n, w);
  };
  for (const w of list) setKey(w.rut, w);
  for (const w of list) for (const k of w.rutHistory || []) setKey(k, w);
  return (rut) => {
    const found = byKey.get(normalizeRut(rut)) || byKey.get(rut);
    return (found?.mergedInto && byId.get(found.mergedInto)) || found || null;
  };
}
