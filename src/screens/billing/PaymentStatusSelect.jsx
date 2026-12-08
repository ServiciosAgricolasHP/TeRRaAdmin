import { PAYMENT_STATUSES } from "./docs";

const ALL_STATUSES = Object.keys(PAYMENT_STATUSES);

// Select inline en cada fila para cambiar el estado de pago de una factura,
// con el estilo del chip del estado actual.
// Las <option> llevan colores explícitos del tema (surface + text): el
// dropdown nativo hereda el fondo del select, y en dark mode los chips de
// color soft (amarillo, rojo claro) dejan ilegibles los items.
// `className` suma clases (el alto mínimo en el teléfono). `statuses` limita
// los estados que se ofrecen (una factura informal no queda en solo neto ni
// se cede).
export function PaymentStatusSelect({ value, onChange, disabled = false, className = "", statuses = ALL_STATUSES }) {
  const meta = PAYMENT_STATUSES[value] || PAYMENT_STATUSES.unpaid;
  const optionStyle = {
    backgroundColor: "var(--color-surface)",
    color: "var(--color-text)",
  };
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className={`rounded-full px-2 py-0.5 text-[10px] font-medium outline-none border-0 cursor-pointer disabled:cursor-wait disabled:opacity-60 ${meta.chip} ${className}`}
    >
      {statuses.map((key) => (
        <option key={key} value={key} style={optionStyle}>{PAYMENT_STATUSES[key].label}</option>
      ))}
    </select>
  );
}
