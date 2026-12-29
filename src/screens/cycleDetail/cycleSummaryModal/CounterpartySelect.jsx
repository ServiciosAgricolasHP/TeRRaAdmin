import { formatRutForDisplay } from "../../../utils/rutUtils";

// La lista vacía que se usa cuando no se pasa la prop: siempre la misma.
const NONE = [];

// El selector de la contraparte a la que se le cobra el ciclo: una opción por
// contraparte de la faena, con su razón social y su RUT, y "No mostrar" para
// que el resumen no la muestre.
export function CounterpartySelect({ counterparties = NONE, value = "", onChange, className = "" }) {
  // El RUT guardado que ya no está entre las contrapartes de la faena sigue
  // como opción: si no, elegirlo de nuevo sería imposible y el selector
  // mostraría otra contraparte.
  const missing = value && !counterparties.some((c) => c.rut === value);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
      {counterparties.map((c) => (
        <option key={c.rut} value={c.rut}>
          {[c.name, formatRutForDisplay(c.rut)].filter(Boolean).join(" · ")}
        </option>
      ))}
      {missing && <option value={value}>{formatRutForDisplay(value)} · ya no está en la faena</option>}
      <option value="">No mostrar</option>
    </select>
  );
}
