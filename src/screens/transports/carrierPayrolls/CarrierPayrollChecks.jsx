import { useState } from "react";
import { SEVERITY, SEVERITY_ICON } from "../../../utils/payrollChecks/checkContext";

// Lo que la revisión encontró en la vista previa de una nómina de transporte.
// Los rojos quedan siempre a la vista, porque son los que no dejan guardar; los
// naranjas se despliegan.

const NONE = [];

export function CarrierPayrollChecks({ checks = NONE }) {
  const [open, setOpen] = useState(false);
  if (checks.length === 0) return null;

  const red = checks.filter((c) => c.severity === SEVERITY.red);
  const rest = checks.filter((c) => c.severity !== SEVERITY.red);
  const shown = open ? checks : red;
  const restCount = rest.reduce((s, c) => s + c.items.length, 0);

  return (
    <div className="space-y-2">
      {shown.map((check) => (
        <div
          key={check.id}
          className={`rounded-md px-3 py-2 text-sm ${
            check.severity === SEVERITY.red
              ? "bg-[var(--color-danger-soft)] text-[var(--color-danger)]"
              : "bg-[var(--color-warning-soft)] text-[var(--color-warning)]"
          }`}
        >
          <div className="font-medium">
            {SEVERITY_ICON[check.severity]} {check.title}
          </div>
          <ul className="mt-1 space-y-0.5">
            {check.items.map((item) => (
              <li key={`${check.id}|${item.carrierId}`}>
                <span className="font-medium">{item.alias}</span>: {item.detail}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {restCount > 0 && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="min-h-8 text-xs text-[var(--color-accent)] hover:underline"
        >
          {open ? "Ocultar los avisos" : `🔎 Ver ${restCount} aviso${restCount === 1 ? "" : "s"}`}
        </button>
      )}
    </div>
  );
}
