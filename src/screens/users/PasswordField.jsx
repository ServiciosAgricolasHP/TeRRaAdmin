import { useId, useState } from "react";
import { attempt } from "../../utils/attempt";
import { generatePassword, PASSWORD_MAX } from "../../utils/userAccounts";

// La contraseña que asigna un admin, a la vista para entregársela a la persona:
// "Generar" propone una fácil de dictar y "Copiar" la deja en el portapapeles.
export default function PasswordField({ value, onChange, disabled = false }) {
  const id = useId();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const { error } = await attempt(() => navigator.clipboard.writeText(value));
    if (error) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const buttonClass =
    "min-h-[32px] shrink-0 rounded-md border border-[var(--color-border)] px-2.5 text-xs font-medium hover:bg-[var(--color-accent-soft)] disabled:opacity-50";

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs text-[var(--color-muted)]">
        Contraseña
      </label>
      <div className="flex gap-1.5">
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setCopied(false);
          }}
          disabled={disabled}
          maxLength={PASSWORD_MAX}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 font-mono text-sm outline-none focus:border-[var(--color-accent)]"
        />
        <button
          type="button"
          onClick={() => {
            onChange(generatePassword());
            setCopied(false);
          }}
          disabled={disabled}
          className={buttonClass}
        >
          Generar
        </button>
        <button type="button" onClick={copy} disabled={disabled || !value} className={buttonClass}>
          {copied ? "✓ Copiada" : "Copiar"}
        </button>
      </div>
    </div>
  );
}

// Una forma de dejarle contraseña a una cuenta, como opción de un modal. Con
// `block`, queda apagada y muestra el motivo en vez de `children`.
export function PasswordChoice({ checked, onSelect, disabled = false, block = null, title, children }) {
  return (
    <label
      className={`flex min-h-[32px] items-start gap-2 rounded-md border px-3 py-2 ${
        checked ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)]" : "border-[var(--color-border)]"
      } ${block ? "opacity-50" : "cursor-pointer"}`}
    >
      <input
        type="radio"
        name="password-choice"
        checked={checked}
        onChange={onSelect}
        disabled={disabled || !!block}
        className="mt-1"
      />
      <span className="min-w-0">
        <span className="block font-medium">{title}</span>
        <span className="block text-[11px] text-[var(--color-muted)]">{block || children}</span>
      </span>
    </label>
  );
}
