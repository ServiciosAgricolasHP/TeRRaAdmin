import { carrierBankView } from "../../../utils/carrierBank";

// La cuenta del transportista dentro de su resumen: a quién se le transfiere,
// con cada dato en su línea y el número listo para copiar. Al que no tiene
// cuenta se lo dice y ofrece cargarla ahí mismo.
//
// Queda fuera de lo que se copia, se descarga y se imprime: eso es para el
// transportista, que su cuenta ya la sabe.

const ACTION =
  "min-h-8 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 hover:bg-[var(--color-accent-soft)]";

export function CarrierBankPanel({ carrier, onEdit, onCopy }) {
  const bank = carrierBankView(carrier?.bank, carrier?.name);

  if (!bank) {
    return (
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-[var(--color-warning)] bg-[var(--color-warning-soft)] px-3 py-2 text-xs text-[var(--color-warning)]">
        <span className="font-medium">⚠ Sin cuenta para transferirle</span>
        <button
          onClick={onEdit}
          className="min-h-8 rounded-md border border-[var(--color-warning)] px-2 py-1 font-medium hover:opacity-90"
        >
          🏦 Completarla
        </button>
      </div>
    );
  }

  const rows = [
    { label: "Titular", value: [bank.holder, bank.rut].filter(Boolean).join(" · ") },
    { label: "Banco", value: [bank.bankName, bank.accountType].filter(Boolean).join(" · ") },
    { label: "Número", value: bank.accountNumber, strong: true },
    { label: "Correo", value: bank.email },
  ].filter((r) => r.value);

  return (
    <div className="mb-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-xs">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <span className="font-medium">🏦 Cuenta para transferirle</span>
        <button onClick={onCopy} className={`${ACTION} ml-auto`} title="Copiar los datos para pegarlos en la transferencia">
          📋 Copiar
        </button>
        <button onClick={onEdit} className={ACTION} title="Corregir la cuenta; se guarda en su ficha">
          ✏️ Cambiar
        </button>
      </div>
      <div className="space-y-0.5">
        {rows.map((r) => (
          <div key={r.label} className="flex gap-2">
            <span className="w-16 shrink-0 text-[var(--color-muted)]">{r.label}</span>
            <span className={`min-w-0 truncate ${r.strong ? "font-medium tabular-nums" : ""}`} title={r.value}>
              {r.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
