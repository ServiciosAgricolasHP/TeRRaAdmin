import { useState } from "react";
import ConfirmDialog from "../../../../components/ConfirmDialog";
import { CopyRut } from "../../../../components/CopyRut";
import { FileViewer } from "../../../../components/FileViewer";
import Modal, { ModalCloseButton } from "../../../../components/Modal";
import { TypeToConfirm } from "../../../../components/TypeToConfirm";
import { useFileUrl } from "../../../../hooks/useFileUrl";
import { useLeaderData } from "../../../../hooks/useLeaderData";
import { applyOnboardingForms, freshApplyContext, rejectOnboardingForm, removeOnboardingForm, reopenOnboardingForm } from "../../../../services/hiringsService";
import { findWorkerByRut } from "../../../../services/workersService";
import { attempt } from "../../../../utils/attempt";
import { dmyOf } from "../../../../utils/dates";
import { employmentError } from "../../../../utils/employment";
import { errorText } from "../../../../utils/errorText";
import { enabledLeaderNames } from "../../../../utils/groupLeaders";
import { FORM_STATUSES } from "../../../../utils/hirings";
import { isLeaderAccount, leaderAccountOf, leaderPaymentFields, leaderWorkerOf } from "../../../../utils/leaderAccounts";
import { applyItem, applyRows, correctionDraftOf, correctionsOf, defaultTakes, hiringEmploymentOf } from "../../../../utils/onboardingApply";
import { normalizeLeader } from "../../../../utils/payroll";
import { normalizeRut } from "../../../../utils/rutUtils";
import { millisOf } from "../../../../utils/syncedList";
import StatusChip from "../StatusChip";
import CorrectionFields from "./formReviewModal/CorrectionFields";

const btnCls = "min-h-9 rounded-md border border-[var(--color-border)] px-4 py-2 text-sm hover:bg-[var(--color-surface-2)] disabled:opacity-50";
const smallBtnCls = "min-h-8 rounded-md border border-[var(--color-border)] px-3 py-1 text-xs hover:bg-[var(--color-surface-2)] disabled:opacity-50";

const whenOf = (ts) => {
  const ms = millisOf(ts);
  return ms ? new Date(ms).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" }) : "";
};

// Las dos caras del carnet.
const PHOTO_SIDES = [
  ["front", "Carnet, frente"],
  ["back", "Carnet, reverso"],
];

// Una foto del carnet, pedida a Storage al mostrarse. Un clic la abre en
// grande, en el visor de archivos (`onOpen`).
function IdPhoto({ path, label, onOpen }) {
  const { url, failed } = useFileUrl(path);
  return (
    <figure className="space-y-1">
      <figcaption className="text-xs text-[var(--color-muted)]">{label}</figcaption>
      {!path ? (
        <div className="flex h-32 items-center justify-center rounded-md border border-dashed border-[var(--color-border)] text-xs text-[var(--color-muted)]">Sin foto</div>
      ) : failed ? (
        <div className="flex h-32 items-center justify-center rounded-md border border-[var(--color-border)] text-xs text-[var(--color-danger)]">No se pudo abrir la foto</div>
      ) : !url ? (
        <div className="flex h-32 items-center justify-center rounded-md border border-[var(--color-border)] text-xs text-[var(--color-muted)]">Cargando…</div>
      ) : (
        <button type="button" onClick={onOpen} title="Ver en grande" className="block w-full cursor-zoom-in">
          <img src={url} alt={label} className="max-h-56 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] object-contain" />
        </button>
      )}
    </figure>
  );
}

// Una ficha de ingreso: lo que escribió la persona, las fotos de su carnet y,
// si ya tiene ficha en TeRRa, la comparación campo por campo. Antes de
// aplicarla, "✎ Corregir" deja arreglar lo que la persona escribió mal: lo
// corregido se marca y se toma. "Aplicar a la ficha" crea al trabajador o le
// escribe los campos elegidos, con las correcciones, y crea su contrato si se
// marca la casilla, que parte sin marcar y se apaga si el contrato se cruza
// con otro período. El líder de grupo se elige antes de aplicarla y queda en
// la ficha del trabajador; "👥 Cuenta del líder" la hace cobrar en la cuenta
// de su líder, como una corrección. Las fotos se ven en grande en el visor de
// archivos, y se pasa de una a la otra. Una rechazada se puede volver a
// revisar. En cualquier estado se puede eliminar, con sus fotos; su cupo
// vuelve al link (`link`, el que la trajo).
export default function FormReviewModal({ form, hiring, worker, employments, employerName, principalName, link, onClose, onDone }) {
  const pending = form.status === "pending";
  const supervisorName = link?.supervisorName || "";
  const [draft, setDraft] = useState(() => correctionDraftOf(form));
  const [editing, setEditing] = useState(false);
  const { corrections, error: paymentError } = correctionsOf(form, draft);
  const fixes = Object.keys(corrections).length ? corrections : null;
  const rows = applyRows(form, worker, pending ? fixes : form.corrections);
  const [takes, setTakes] = useState(() => new Set(defaultTakes(rows)));
  const target = worker || { id: form.rut, rut: form.rut, name: form.name };
  const employmentProblem = employmentError(employments, hiringEmploymentOf(hiring, target));
  const [withEmployment, setWithEmployment] = useState(false);
  const { leaderDocs, workers } = useLeaderData(pending);
  const initialLeader = normalizeLeader(worker?.groupLeader?.[0]);
  const [leader, setLeader] = useState(initialLeader);
  const enabledLeaders = enabledLeaderNames(leaderDocs);
  const leaderChoices = leader && !enabledLeaders.includes(leader) ? [...enabledLeaders, leader] : enabledLeaders;
  const leaderAccount = leaderAccountOf(leaderWorkerOf(workers, leader, worker?.id || normalizeRut(form.rut)));
  const onLeaderAccount = isLeaderAccount(draft, leaderAccount);
  const [rejecting, setRejecting] = useState(false);
  const [viewing, setViewing] = useState(null);
  const photos = PHOTO_SIDES.filter(([side]) => form.idPhotos?.[side]).map(([side, name]) => ({
    path: form.idPhotos[side],
    name,
    contentType: "image/*",
    context: form.name,
  }));
  const [removing, setRemoving] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const status = FORM_STATUSES[form.status] || FORM_STATUSES.pending;

  // Corregir un dato lo toma.
  const edit = (key, update) => {
    setDraft(update);
    if (worker) setTakes((prev) => new Set(prev).add(key));
  };
  const takeLeaderAccount = () => edit("bank", (d) => ({ ...d, ...leaderPaymentFields(leaderAccount, normalizeRut(d.rut)) }));
  const undoCorrections = () => {
    setDraft(correctionDraftOf(form));
    setEditing(false);
  };

  const toggle = (key) =>
    setTakes((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const run = async (action, fallback) => {
    setBusy(true);
    setError("");
    const { error: err } = await attempt(action);
    setBusy(false);
    if (err) return setError(errorText(err, fallback));
    onDone();
  };

  // Con las listas al día: si la persona tiene ficha recién creada en otro
  // equipo, se vuelve a revisar antes de escribir.
  const apply = () => {
    if (paymentError) {
      setEditing(true);
      setError(`Revisa la forma de pago: ${paymentError}`);
      return;
    }
    const chosen = [...takes].filter((key) => rows.find((r) => r.key === key)?.choosable);
    return run(async () => {
      const ctx = await freshApplyContext();
      const current = ctx.workerOf(form.rut) || (await findWorkerByRut(form.rut));
      if (!worker && current) {
        throw new Error("Esta persona ya tiene ficha en TeRRa: se creó recién en otro equipo. Cierra y vuelve a abrir la ficha de ingreso para compararla.");
      }
      const item = applyItem({ form, worker: current, takes: chosen, hiring, employments: ctx.employments, withEmployment, corrections: fixes, leader });
      if (withEmployment && !item.employment) throw new Error(`No se puede crear el contrato: ${item.employmentSkip}`);
      await applyOnboardingForms([item]);
    }, "No se pudo aplicar la ficha.");
  };

  const reject = () => run(() => rejectOnboardingForm(form.id, reason), "No se pudo rechazar la ficha.");
  const reopen = () => run(() => reopenOnboardingForm(form.id), "No se pudo volver a revisar la ficha.");
  const remove = async () => {
    await run(() => removeOnboardingForm(form, link), "No se pudo eliminar la ficha.");
    setRemoving(false);
  };
  const removeMessage = `Se elimina la ficha de ingreso de ${form.name}, con las fotos del carnet, y su cupo vuelve al link${supervisorName ? ` de ${supervisorName}` : ""}.`;

  const footer = pending ? (
    rejecting ? (
      <>
        <button type="button" onClick={() => setRejecting(false)} disabled={busy} className={btnCls}>
          Volver
        </button>
        <button type="button" onClick={reject} disabled={busy} className="min-h-9 rounded-md bg-[var(--color-danger)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {busy ? "Rechazando…" : "Rechazar ficha"}
        </button>
      </>
    ) : (
      <>
        <button type="button" onClick={() => setRejecting(true)} disabled={busy} className={`${btnCls} sm:mr-auto`}>
          Rechazar
        </button>
        <ModalCloseButton onClick={onClose} className={btnCls}>
          Cerrar
        </ModalCloseButton>
        <button type="button" onClick={apply} disabled={busy} className="min-h-9 rounded-md bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-[var(--color-accent-fg)] disabled:opacity-60">
          {busy ? "Aplicando…" : worker ? "Aplicar a la ficha" : "Crear la ficha"}
        </button>
      </>
    )
  ) : (
    <>
      {form.status === "rejected" && (
        <button type="button" onClick={reopen} disabled={busy} className={`${btnCls} sm:mr-auto`}>
          Volver a revisar
        </button>
      )}
      <button type="button" onClick={onClose} disabled={busy} className={btnCls}>
        Cerrar
      </button>
    </>
  );

  return (
    <Modal open onClose={onClose} title={form.name} size="xl" dirty={(!!fixes || leader !== initialLeader) && !busy} busy={busy} section="Ficha de ingreso" footer={footer}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <CopyRut rut={form.rut} className="font-medium" />
          <StatusChip tone={status.tone}>{status.label}</StatusChip>
          <span className="text-xs text-[var(--color-muted)]">
            Enviada {whenOf(form.submittedAt)}
            {supervisorName ? ` por el link de ${supervisorName}` : ""}
            {form.consentAt ? ` · aceptó el uso de sus datos ${whenOf(form.consentAt)}` : ""}
          </span>
          <button type="button" onClick={() => setRemoving(true)} disabled={busy} className={`${smallBtnCls} ml-auto text-[var(--color-danger)]`}>
            Eliminar
          </button>
        </div>

        {form.status === "applied" && (
          <p className="rounded-md border border-[var(--color-success)] bg-[var(--color-success-soft)] px-3 py-2 text-sm">
            Aplicada {whenOf(form.resolvedAt)}
            {form.resolvedByName ? ` por ${form.resolvedByName}` : ""}
            {form.employmentId ? ", con su contrato." : ", sin contrato."}
          </p>
        )}
        {form.status === "rejected" && (
          <p className="rounded-md border border-[var(--color-danger)] bg-[var(--color-danger-soft)] px-3 py-2 text-sm">
            Rechazada {whenOf(form.resolvedAt)}
            {form.resolvedByName ? ` por ${form.resolvedByName}` : ""}
            {form.rejectReason ? `: ${form.rejectReason}` : "."}
          </p>
        )}

        <div className="grid gap-4 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
          <div className="grid grid-cols-2 content-start gap-2 md:grid-cols-1">
            {PHOTO_SIDES.map(([side, label]) => (
              <IdPhoto key={side} path={form.idPhotos?.[side]} label={label} onOpen={() => setViewing(form.idPhotos?.[side])} />
            ))}
          </div>

          <div className="min-w-0 space-y-2">
            {pending && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm">
                  {worker ? (
                    <>
                      Ya tiene ficha en TeRRa: <span className="font-medium">{worker.name}</span>. Marca lo que se reemplaza.
                    </>
                  ) : (
                    "No tiene ficha en TeRRa: se crea con estos datos."
                  )}
                </p>
                <div className="flex flex-wrap gap-2">
                  {fixes && (
                    <button type="button" onClick={undoCorrections} disabled={busy} className={smallBtnCls}>
                      ↺ Deshacer correcciones
                    </button>
                  )}
                  <button type="button" onClick={() => setEditing(!editing)} disabled={busy} className={smallBtnCls}>
                    {editing ? "Ver comparación" : "✎ Corregir"}
                  </button>
                </div>
              </div>
            )}
            {pending && editing ? (
              <CorrectionFields
                rows={rows}
                draft={draft}
                onEdit={edit}
                worker={worker}
                takes={takes}
                onTake={toggle}
                paymentError={paymentError}
                leaderAccount={leaderAccount}
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[var(--color-border)]">
                <table className="w-full text-sm">
                  <thead className="bg-[var(--color-surface-2)] text-left text-xs text-[var(--color-muted)]">
                    <tr>
                      <th className="px-3 py-2">Dato</th>
                      {worker && <th className="px-3 py-2">En TeRRa</th>}
                      <th className="px-3 py-2">En la ficha de ingreso</th>
                      {worker && pending && <th className="px-3 py-2 text-center">Usar</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.key} className="border-t border-[var(--color-border)] align-top">
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted)]">{r.label}</td>
                        {worker && <td className="break-words px-3 py-1.5">{r.current || <span className="text-[var(--color-muted)]">—</span>}</td>}
                        <td className={`break-words px-3 py-1.5 ${worker && r.choosable && takes.has(r.key) ? "font-medium text-[var(--color-accent)]" : ""}`}>
                          {r.incoming || <span className="text-[var(--color-muted)]">{["pensionFund", "healthInsurance"].includes(r.key) ? "No sabe" : "—"}</span>}
                          {r.corrected && (
                            <span className="block text-xs font-normal text-[var(--color-warning)]">Corregido · escribió: {r.original || "—"}</span>
                          )}
                        </td>
                        {worker && pending && (
                          <td className="px-3 py-1.5 text-center">
                            {r.choosable ? (
                              <input type="checkbox" checked={takes.has(r.key)} onChange={() => toggle(r.key)} aria-label={`Usar ${r.label} de la ficha de ingreso`} className="h-4 w-4" />
                            ) : r.same ? (
                              <span className="text-xs text-[var(--color-muted)]">igual</span>
                            ) : null}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {pending && (
              <div className="flex flex-wrap items-end gap-2 rounded-md border border-[var(--color-border)] px-3 py-2 text-sm">
                <label className="min-w-0 flex-1">
                  <span className="mb-1 block text-xs text-[var(--color-muted)]">Líder de grupo</span>
                  <select
                    value={leader}
                    onChange={(e) => setLeader(e.target.value)}
                    disabled={busy}
                    className="min-h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm"
                  >
                    <option value="">— Sin líder —</option>
                    {leaderChoices.map((l) => (
                      <option key={l} value={l}>
                        {enabledLeaders.includes(l) ? l : `${l} (fuera de la lista)`}
                      </option>
                    ))}
                  </select>
                </label>
                {leaderAccount &&
                  (onLeaderAccount ? (
                    <span className="rounded bg-[var(--color-accent-soft)] px-2 py-1 text-xs text-[var(--color-accent)]">👥 Cobra en la cuenta de {leaderAccount.name}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={takeLeaderAccount}
                      disabled={busy}
                      title={`Cobrar en la cuenta de ${leaderAccount.name}, líder de ${leaderAccount.group}`}
                      className={`${smallBtnCls} min-h-9`}
                    >
                      👥 Cuenta del líder
                    </button>
                  ))}
              </div>
            )}

            {pending && (
              <label className={`flex items-start gap-2 rounded-md border border-[var(--color-border)] px-3 py-2 text-sm ${employmentProblem ? "opacity-70" : ""}`}>
                <input
                  type="checkbox"
                  checked={withEmployment}
                  disabled={!!employmentProblem}
                  onChange={(e) => setWithEmployment(e.target.checked)}
                  className="mt-0.5 h-4 w-4"
                />
                <span>
                  Crear su contrato con {employerName} para {principalName}, desde el {dmyOf(hiring.startDate)}
                  {hiring.endDate ? ` hasta el ${dmyOf(hiring.endDate)}` : ", sin término"}.
                  {employmentProblem && <span className="block text-xs text-[var(--color-warning)]">No se puede: {employmentProblem}</span>}
                </span>
              </label>
            )}

            {rejecting && (
              <label className="block">
                <span className="mb-1 block text-sm text-[var(--color-muted)]">
                  Motivo (opcional). La ficha queda guardada como rechazada y la persona ya no puede corregirla ni volver a enviarla por este link.
                </span>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                  maxLength={300}
                  autoFocus
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
                />
              </label>
            )}

            {error && <p className="text-sm text-[var(--color-danger)]">{error}</p>}
          </div>
        </div>
      </div>

      {removing && form.status === "applied" && (
        <TypeToConfirm
          word="eliminar"
          title="Eliminar ficha de ingreso"
          message={`${removeMessage} Ya está aplicada: su ficha de trabajador y su contrato quedan como están.`}
          confirmLabel="Eliminar"
          busy={busy}
          onConfirm={remove}
          onCancel={() => setRemoving(false)}
        />
      )}
      <ConfirmDialog
        open={removing && form.status !== "applied"}
        title="Eliminar ficha de ingreso"
        message={`${removeMessage} Si la persona la vuelve a enviar, llega como nueva.`}
        confirmLabel="Eliminar"
        danger
        busy={busy}
        onConfirm={remove}
        onCancel={() => setRemoving(false)}
      />
      {viewing && (
        <FileViewer files={photos} startIndex={Math.max(0, photos.findIndex((f) => f.path === viewing))} onClose={() => setViewing(null)} />
      )}
    </Modal>
  );
}
