// Las marcas que pone Nómina en una jornada: en qué nómina está, cuándo y quién
// la etiquetó, y cuándo y quién la marcó pagada. Las escribe solo Nómina
// (`services/payrollsService.js`).
export const PAYROLL_MARKS = ["payrollId", "payrollTaggedAt", "payrollTaggedBy", "paidAt", "paidBy"];

// La jornada sin las marcas de nómina. La grilla guarda con `merge` su copia de
// la jornada, la que cargó al abrirse: sin las marcas, la jornada conserva las
// que tiene en el servidor, aunque Nómina las haya cambiado después.
export function withoutPayrollMarks(data) {
  const out = { ...data };
  for (const key of PAYROLL_MARKS) delete out[key];
  return out;
}
