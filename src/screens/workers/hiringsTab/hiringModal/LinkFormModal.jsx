import { useState } from "react";
import Modal, { ModalCloseButton } from "../../../../components/Modal";
import { createOnboardingLink, updateOnboardingLink } from "../../../../services/hiringsService";
import { attempt } from "../../../../utils/attempt";
import { errorText } from "../../../../utils/errorText";
import { hasChanges } from "../../../../utils/formChanges";
import { linkDraft, linkError, linkMargin, linkPatch } from "../../../../utils/hirings";

const inputCls =
  "w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]";
const labelCls = "mb-1 block text-sm text-[var(--color-muted)]";

// Un link nuevo de la contratación, o los cupos y el vencimiento de uno que
// ya existe. Lo recibe un supervisor y lo reenvía a su grupo.
export default function LinkFormModal({ hiring, link = null, today, onClose, onSaved }) {
  const [initial] = useState(() =>
    link ? { supervisorName: link.supervisorName || "", maxUses: String(link.maxUses ?? ""), expiresOn: link.expiresOn || "" } : linkDraft(hiring, today),
  );
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const used = Number(link?.usedCount) || 0;

  const set = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    const problem = linkError(draft, { usedCount: used, today });
    if (problem) return setError(problem);
    setError("");
    setBusy(true);
    const data = linkPatch(draft);
    const { value, error: err } = await attempt(() => (link ? updateOnboardingLink(link.id, data) : createOnboardingLink({ hiringId: hiring.id, ...data })));
    setBusy(false);
    if (err) return setError(errorText(err, "No se pudo guardar el link."));
    onSaved(value);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={link ? "Cupos y vencimiento" : "Nuevo link"}
      size="md"
      busy={busy}
      dirty={!busy && hasChanges(initial, draft)}
      footer={
        <>
          {error && <p className="w-full self-center text-sm text-[var(--color-danger)] sm:mr-auto sm:w-auto">{error}</p>}
          <ModalCloseButton className="min-h-9 rounded-md border border-[var(--color-border)] px-4 py-2 text-sm hover:bg-[var(--color-surface-2)]">Cancelar</ModalCloseButton>
          <button
            type="submit"
            form="link-form"
            disabled={busy}
            className="min-h-9 rounded-md bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-[var(--color-accent-fg)] disabled:opacity-60"
          >
            {busy ? "Guardando…" : link ? "Guardar" : "Crear link"}
          </button>
        </>
      }
    >
      <form id="link-form" onSubmit={save} className="space-y-3">
        <label className="block">
          <span className={labelCls}>Para quién (el supervisor que lo reenvía)</span>
          <input value={draft.supervisorName} onChange={set("supervisorName")} maxLength={80} autoFocus={!link} className={inputCls} />
        </label>
        <label className="block">
          <span className={labelCls}>Cupos</span>
          <input
            inputMode="numeric"
            value={draft.maxUses}
            onChange={(e) => setDraft((d) => ({ ...d, maxUses: e.target.value.replace(/\D/g, "").slice(0, 4) }))}
            className={inputCls}
          />
          <span className="mt-1 block text-xs text-[var(--color-muted)]">
            {link
              ? `Ya recibió ${used} ficha${used === 1 ? "" : "s"}. Corregir una ficha no gasta cupo.`
              : `Las personas de su grupo más un margen (${linkMargin(hiring.expectedCount)} sobre ${hiring.expectedCount}) para un RUT mal escrito o alguien de más.`}
          </span>
        </label>
        <label className="block">
          <span className={labelCls}>Recibe fichas hasta el</span>
          <input type="date" value={draft.expiresOn} min={today} onChange={set("expiresOn")} className={inputCls} />
        </label>
      </form>
    </Modal>
  );
}
