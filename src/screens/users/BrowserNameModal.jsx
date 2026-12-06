import { useState } from "react";
import Modal, { ModalCloseButton } from "../../components/Modal";
import TextField from "../../components/TextField";
import { hasChanges } from "../../utils/formChanges";
import { attempt } from "../../utils/attempt";

const MAX_LENGTH = 40;

// El nombre de un navegador ("PC Oficina"), para distinguir equipos que salen
// iguales ("Chrome en Windows"). `browser` es una fila de `browsersOf`;
// `onSave(name)` guarda (vacío lo quita) y cierra.
export default function BrowserNameModal({ browser, accounts, onClose, onSave }) {
  const [name, setName] = useState(browser.name);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const { error } = await attempt(() => onSave(name));
    setBusy(false);
    if (error) throw error;
  };

  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      dirty={!busy && hasChanges({ name: browser.name }, { name })}
      title="Nombre del navegador"
      size="sm"
      footer={
        <>
          <ModalCloseButton disabled={busy} className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm disabled:opacity-60">
            Cancelar
          </ModalCloseButton>
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-60"
          >
            {busy ? "Guardando…" : "Guardar"}
          </button>
        </>
      }
    >
      <p className="mb-1 text-sm font-medium">
        {browser.label}
        {browser.model ? ` (${browser.model})` : ""}
      </p>
      <p className="mb-3 text-xs text-[var(--color-muted)]">
        Para distinguir equipos que salen con el mismo navegador. El nombre queda en{" "}
        {accounts === 1 ? "la cuenta que entró" : `las ${accounts} cuentas que entraron`} desde este navegador; vacío, se quita.
      </p>
      <TextField
        label="Nombre"
        value={name}
        onChange={(v) => setName(v.slice(0, MAX_LENGTH))}
        placeholder="PC oficina"
        autoFocus
      />
    </Modal>
  );
}
