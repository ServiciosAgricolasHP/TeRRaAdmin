import { useState } from "react";
import Modal, { ModalCloseButton } from "../Modal";
import { formatRutForDisplay } from "../../utils/rutUtils";

const btnCls = "min-h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-4 py-2 text-sm hover:bg-[var(--color-accent-soft)] disabled:opacity-60";

// Al guardar una ficha que cambia su cuenta propia, las otras fichas que
// cobran en la cuenta anterior (`sharers`): se eligen las que cambian con
// ella, todas marcadas al abrir, y `onSave` recibe las elegidas (ninguna con
// "Guardar solo esta"). Si la ficha pasa a efectivo (`toCash`), solo avisa que
// las demás siguen con la cuenta anterior.
export default function SharedAccountDialog({ ownerName, sharers, toCash, busy, onSave, onCancel }) {
  const [picked, setPicked] = useState(() => new Set(sharers.map((w) => w.id)));
  const chosen = sharers.filter((w) => picked.has(w.id));
  const n = sharers.length;
  const toggle = (id) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const footer = toCash ? (
    <>
      <ModalCloseButton className={btnCls}>Cancelar</ModalCloseButton>
      <button type="button" onClick={() => onSave([])} disabled={busy} className="min-h-9 rounded-md bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-[var(--color-accent-fg)] disabled:opacity-60">
        {busy ? "Guardando…" : "Guardar"}
      </button>
    </>
  ) : (
    <>
      <ModalCloseButton className={`${btnCls} sm:mr-auto`}>Cancelar</ModalCloseButton>
      <button type="button" onClick={() => onSave([])} disabled={busy} className={btnCls}>
        Guardar solo esta
      </button>
      <button
        type="button"
        onClick={() => onSave(chosen)}
        disabled={busy || chosen.length === 0}
        className="min-h-9 rounded-md bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-[var(--color-accent-fg)] disabled:opacity-60"
      >
        {busy ? "Guardando…" : `Guardar y cambiar ${chosen.length === 1 ? "1 ficha" : `${chosen.length} fichas`}`}
      </button>
    </>
  );

  return (
    <Modal open onClose={onCancel} title="Cuenta compartida" size="md" busy={busy} footer={footer}>
      <div className="space-y-3 text-sm">
        <p>
          {n === 1 ? "Esta ficha cobra" : `Estas ${n} fichas cobran`} en la cuenta anterior de <span className="font-medium">{ownerName}</span>
          {toCash ? ", que pasa a efectivo:" : ":"}
        </p>
        <ul className="max-h-72 space-y-1 overflow-y-auto rounded-md border border-[var(--color-border)] p-2">
          {sharers.map((w) => (
            <li key={w.id}>
              {toCash ? (
                <span className="flex min-h-8 items-center justify-between gap-2 px-1">
                  <span className="truncate">{w.name}</span>
                  <span className="shrink-0 text-xs text-[var(--color-muted)]">{formatRutForDisplay(w.rut || w.id)}</span>
                </span>
              ) : (
                <label className="flex min-h-8 items-center gap-2 px-1">
                  <input type="checkbox" checked={picked.has(w.id)} onChange={() => toggle(w.id)} className="h-4 w-4" />
                  <span className="min-w-0 flex-1 truncate">{w.name}</span>
                  <span className="shrink-0 text-xs text-[var(--color-muted)]">{formatRutForDisplay(w.rut || w.id)}</span>
                </label>
              )}
            </li>
          ))}
        </ul>
        <p className="text-xs text-[var(--color-muted)]">
          {toCash
            ? "Siguen cobrando en esa cuenta. Si ya no corresponde, cámbiala en cada ficha."
            : "Las marcadas pasan a la cuenta nueva, con el mismo titular. Las demás quedan con la cuenta anterior. Una nómina ya generada toma la cuenta nueva al recalcularla."}
        </p>
      </div>
    </Modal>
  );
}
