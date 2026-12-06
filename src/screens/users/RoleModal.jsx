import { useState } from "react";
import Modal, { ModalCloseButton } from "../../components/Modal";
import { hasChanges } from "../../utils/formChanges";
import { attempt } from "../../utils/attempt";
import { ROLE_OPTIONS, roleChoiceBlock } from "../../utils/userAccounts";

// El rol de una cuenta, elegido por un admin. `onSave(role)` guarda y cierra.
export default function RoleModal({ profile, name, onClose, onSave }) {
  const current = ROLE_OPTIONS.some((r) => r.value === profile.role) ? profile.role : "user";
  const [role, setRole] = useState(current);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const { error } = await attempt(() => onSave(role));
    setBusy(false);
    if (error) throw error;
  };

  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      dirty={!busy && hasChanges({ role: current }, { role })}
      title={`Rol · ${name}`}
      size="sm"
      footer={
        <>
          <ModalCloseButton className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm">
            Cancelar
          </ModalCloseButton>
          <button
            type="button"
            onClick={save}
            disabled={busy || role === current}
            className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-60"
          >
            {busy ? "Guardando…" : "Guardar"}
          </button>
        </>
      }
    >
      <div className="space-y-2" role="radiogroup" aria-label="Rol">
        {ROLE_OPTIONS.map((option) => {
          const blocked = roleChoiceBlock(profile, option.value);
          const selected = role === option.value;
          return (
            <label
              key={option.value}
              className={`flex min-h-[32px] cursor-pointer gap-2 rounded-md border p-2 text-sm ${
                selected ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)]" : "border-[var(--color-border)]"
              } ${blocked ? "cursor-not-allowed opacity-50" : ""}`}
            >
              <input
                type="radio"
                name="role"
                value={option.value}
                checked={selected}
                disabled={!!blocked}
                onChange={() => setRole(option.value)}
                className="mt-0.5"
              />
              <span>
                <span className="font-medium">{option.label}</span>
                <span className="block text-xs text-[var(--color-muted)]">{blocked || option.description}</span>
              </span>
            </label>
          );
        })}
      </div>
    </Modal>
  );
}
