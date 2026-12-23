import { useState } from "react";
import ConfirmDialog from "../../../../components/ConfirmDialog";
import { useToast } from "../../../../contexts/ToastContext";
import { onboardingFormUrl, removeOnboardingLink, updateOnboardingLink } from "../../../../services/hiringsService";
import { attempt } from "../../../../utils/attempt";
import { dmyOf } from "../../../../utils/dates";
import { errorText } from "../../../../utils/errorText";
import { LINK_STATES, linkMessage, linkState, linkUrl } from "../../../../utils/hirings";
import StatusChip from "../StatusChip";
import LinkFormModal from "./LinkFormModal";

const btnCls =
  "min-h-8 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-2.5 py-1 text-xs hover:bg-[var(--color-accent-soft)] disabled:opacity-50";

// Los links de la contratación: a quién se le entregó cada uno, cuántas
// fichas recibió de sus cupos y hasta cuándo. El mensaje con el link se copia
// o se abre en WhatsApp para mandárselo al supervisor. Un link se revoca si se
// filtró; sus fichas siguen. Uno que nunca recibió fichas se puede eliminar.
export default function HiringLinks({ hiring, links, forms, employerName, principalName, today, onChanged }) {
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const [revoking, setRevoking] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const closed = hiring.status === "closed";
  const withForms = new Set(forms.map((f) => f.linkId));

  const messageOf = (link) =>
    linkMessage({ url: linkUrl(link.id, onboardingFormUrl), employerName, principalName, startDate: hiring.startDate, expiresOn: link.expiresOn });

  const copy = async (link) => {
    const { error } = await attempt(() => navigator.clipboard.writeText(messageOf(link)));
    if (error) toast.error("No se pudo copiar el mensaje.");
    else toast.success(`Mensaje para ${link.supervisorName} copiado`);
  };

  const revoke = async () => {
    if (!revoking) return;
    setBusy(true);
    const { error } = await attempt(() => updateOnboardingLink(revoking.id, { revoked: true }));
    setBusy(false);
    if (error) return toast.error(errorText(error, "No se pudo revocar el link."));
    setRevoking(null);
    toast.success("Link revocado");
    onChanged();
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    const { error } = await attempt(() => removeOnboardingLink(removing.id));
    setBusy(false);
    setRemoving(null);
    if (error) return toast.error(errorText(error, "No se pudo eliminar el link."));
    toast.success("Link eliminado");
    onChanged();
  };

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Links ({links.length})</h3>
        <button
          type="button"
          onClick={() => setEditing("new")}
          disabled={closed}
          title={closed ? "La contratación está cerrada" : undefined}
          className="min-h-9 rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] disabled:opacity-50"
        >
          + Link
        </button>
      </div>
      {links.length === 0 ? (
        <p className="rounded-md border border-dashed border-[var(--color-border)] px-3 py-4 text-center text-sm text-[var(--color-muted)]">
          Crea un link para cada supervisor: lo reenvía a su grupo y cada persona llena su ficha desde el teléfono.
        </p>
      ) : (
        <ul className="space-y-2">
          {links.map((link) => {
            const state = linkState(link, hiring, today);
            const url = linkUrl(link.id, onboardingFormUrl);
            const live = state === "active" || state === "full";
            const usable = !link.revoked && !closed;
            const removable = !(Number(link.usedCount) > 0) && !withForms.has(link.id);
            return (
              <li key={link.id} className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{link.supervisorName}</span>
                  <StatusChip tone={LINK_STATES[state].tone}>{LINK_STATES[state].label}</StatusChip>
                  <span className="text-xs text-[var(--color-muted)]">
                    {Number(link.usedCount) || 0} de {link.maxUses} fichas · hasta el {dmyOf(link.expiresOn)}
                  </span>
                </div>
                <div className="mt-1 truncate font-mono text-xs text-[var(--color-muted)]" title={url}>
                  {url}
                </div>
                {(usable || removable) && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {usable && live && (
                      <>
                        <button type="button" onClick={() => copy(link)} className={btnCls}>
                          📋 Copiar mensaje
                        </button>
                        <a href={`https://wa.me/?text=${encodeURIComponent(messageOf(link))}`} target="_blank" rel="noreferrer" className={`${btnCls} inline-flex items-center`}>
                          WhatsApp
                        </a>
                      </>
                    )}
                    {usable && (
                      <>
                        <button type="button" onClick={() => setEditing(link)} className={btnCls}>
                          ✎ Cupos y vencimiento
                        </button>
                        <button type="button" onClick={() => setRevoking(link)} className={`${btnCls} text-[var(--color-danger)]`}>
                          Revocar
                        </button>
                      </>
                    )}
                    {removable && (
                      <button type="button" onClick={() => setRemoving(link)} className={`${btnCls} text-[var(--color-danger)]`}>
                        Eliminar
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <LinkFormModal
          hiring={hiring}
          link={editing === "new" ? null : editing}
          today={today}
          onClose={() => setEditing(null)}
          onSaved={() => {
            const created = editing === "new";
            setEditing(null);
            toast.success(created ? "Link creado: copia el mensaje para el supervisor" : "Link actualizado");
            onChanged();
          }}
        />
      )}
      <ConfirmDialog
        open={!!revoking}
        title="Revocar link"
        message={`El link de ${revoking?.supervisorName || ""} deja de recibir fichas, también para corregirlas. Las que ya llegaron siguen aquí.`}
        confirmLabel="Revocar"
        danger
        busy={busy}
        onConfirm={revoke}
        onCancel={() => setRevoking(null)}
      />
      <ConfirmDialog
        open={!!removing}
        title="Eliminar link"
        message={`El link de ${removing?.supervisorName || ""} no recibió fichas. Se elimina y deja de funcionar.`}
        confirmLabel="Eliminar"
        danger
        busy={busy}
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </section>
  );
}
