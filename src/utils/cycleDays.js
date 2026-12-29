// Los días del ciclo (`cycle.days`) frente a los días de sus jornadas.

// Las fechas con jornadas que el ciclo no lista. Una jornada guarda su fecha
// y no depende de `cycle.days`, así que un día que sale del ciclo deja su
// producción fuera de la grilla, del resumen y de la nómina.
export function orphanWorkdayDays(workdays, days) {
  const listed = new Set(days || []);
  const orphans = new Set();
  for (const w of workdays || []) {
    if (w?.date && !listed.has(w.date)) orphans.add(w.date);
  }
  return [...orphans].sort();
}

// Los días del ciclo con los que se agregan, sin repetidos y ordenados.
export function withDays(days, toAdd) {
  return [...new Set([...(days || []), ...(toAdd || [])])].sort();
}
