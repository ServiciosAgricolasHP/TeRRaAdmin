import { useId, useMemo, useState } from "react";
import Modal, { ModalCloseButton } from "./Modal";
import TextField from "./TextField";
import { ensureGroupLeaders, workersService } from "../services";
import { enabledLeaderNames, leadableGroups } from "../utils/groupLeaders";
import { leaderAccountOf, leaderWorkerOf } from "../utils/leaderAccounts";
import { normalizeLeader } from "../utils/payroll";
import { accountSharersOnChange, createWorker, findWorkerByRut, moveSharedAccount } from "../services/workersService";
import { formatRutForDisplay, normalizeRut, validateRut, isForeignRut } from "../utils/rutUtils";
import { toProperName } from "../utils/nameUtils";
import { findSimilarWorkers } from "../utils/similarity";
import { hasChanges } from "../utils/formChanges";
import { personalDataOf, personalDataPatch } from "../utils/workerPersonalData";
import PersonalDataFields from "./workerEditModal/PersonalDataFields";
import PaymentSection from "./PaymentSection";
import EmploymentHistory from "./workerEditModal/EmploymentHistory";
import WorkerShareModal from "./workerEditModal/WorkerShareModal";
import SharedAccountDialog from "./workerEditModal/SharedAccountDialog";
import LeadsGroupField from "./workerEditModal/LeadsGroupField";
import { ACCOUNT_TYPE_RUT, DEFAULT_BANK_CODE, isCashBank, paymentFieldsOf, paymentOfForm } from "../utils/banks";
import { attempt } from "../utils/attempt";
import { useValuesChanged } from "../hooks/useValuesChanged";
import { useReadSection } from "../hooks/useReadSection";
import { useLeaderData } from "../hooks/useLeaderData";
import { errorText } from "../utils/errorText";

// `draft`: en un alta, el RUT y el nombre con que parte (`{ rut, name }`), como
// lo que se buscó sin encontrarlo. "👥 Lidera el grupo" une la ficha con su
// grupo (`leadsGroup`): su cuenta es la que ofrece "👥 Cuenta del líder" en la
// ficha de quien tiene ese líder. Al guardar una cuenta propia que cambió, si
// otras fichas cobran en ella, se elige cuáles cambian con ella
// (`SharedAccountDialog`).
export default function WorkerEditModal({ open, mode, worker, draft, allWorkers = [], onClose, onSaved }) {
  useReadSection("Ficha del trabajador", open);
  const isCreate = mode === "create";
  const [form, setForm] = useState(null);
  // Cómo se abrió la ficha, para avisar si se cierra con cambios sin guardar.
  const [baseline, setBaseline] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [overrideSimilar, setOverrideSimilar] = useState(false);
  const [allowNewLeader, setAllowNewLeader] = useState(false);
  const { leaderDocs, workers } = useLeaderData(open);
  const [sharing, setSharing] = useState(false);
  // Las fichas que comparten la cuenta que cambia, mientras se elige qué hacer.
  const [sharedPrompt, setSharedPrompt] = useState(null);
  // El pie fijo del modal envía el formulario por su id.
  const formId = useId();

  if (useValuesChanged([open, worker, isCreate, draft], { onMount: true }) && open) {
    setError("");
    setSharing(false);
    setSharedPrompt(null);
    setOverrideSimilar(false);
    setAllowNewLeader(false);
    let initial;
    if (isCreate) {
      initial = {
        rut: draft?.rut || "",
        name: draft?.name || "",
        email: "",
        groupLeader: "",
        groupLeaderHistory: [],
        leadsGroup: "",
        bd_paymentRut: "",
        paymentName: "",
        bd_accountNumber: "",
        bd_accountType: ACCOUNT_TYPE_RUT,
        bd_bankCode: DEFAULT_BANK_CODE,
        ...personalDataOf(null),
      };
    } else {
      // Muestra el rut actual (campo `rut`), no el id, que es el rut con que
      // se creó el trabajador y no cambia. Sin campo `rut`, usa el id.
      const rut = worker?.rut || worker?.id || "";
      initial = {
        rut,
        name: worker?.name || "",
        email: worker?.email || "",
        groupLeader: worker?.groupLeader?.[0] || "",
        groupLeaderHistory: worker?.groupLeader || [],
        leadsGroup: normalizeLeader(worker?.leadsGroup),
        ...paymentFieldsOf(worker?.bankDetails, worker?.paymentName, rut),
        ...personalDataOf(worker),
      };
    }
    setForm(initial);
    setBaseline(initial);
  }

  const formName = form?.name || "";
  const similarMatches = useMemo(() => {
    if (!isCreate || formName.trim().length < 3) return [];
    return findSimilarWorkers(formName, allWorkers, { threshold: 0.8, limit: 4 });
  }, [isCreate, formName, allWorkers]);

  const existingLeaders = useMemo(() => enabledLeaderNames(leaderDocs), [leaderDocs]);
  // El líder que ya tiene la ficha, aunque no esté en la lista: se puede
  // guardar la ficha sin cambiarlo.
  const currentLeader = normalizeLeader(form?.groupLeaderHistory?.[0]);
  const leaderChoices = currentLeader && !existingLeaders.includes(currentLeader) ? [...existingLeaders, currentLeader] : existingLeaders;
  // Los grupos que puede liderar, con el que ya lidera aunque no esté en la
  // lista, y la ficha que hoy lidera el elegido, que lo deja al guardar.
  const leadsGroup = normalizeLeader(form?.leadsGroup);
  const leadable = leadableGroups(leaderDocs);
  const leadChoices = leadsGroup && !leadable.includes(leadsGroup) ? [...leadable, leadsGroup] : leadable;
  const previousLead = leadsGroup ? leaderWorkerOf(workers, leadsGroup, worker?.id) : null;
  // La cuenta del líder de su grupo, si otra ficha lo lidera.
  const leaderAccount = leaderAccountOf(leaderWorkerOf(workers, form?.groupLeader, worker?.id));

  const showSimilarBlock = isCreate && similarMatches.length > 0;
  const isForeign = form ? isForeignRut(form.rut) : false;
  const requireOverride = showSimilarBlock && (isForeign || similarMatches.some((m) => m.score >= 0.92));
  // Los respaldos de la cuenta al pasar a efectivo no son datos de la ficha.
  const dirty = hasChanges(baseline, form, {
    ignore: ["bd_prevBankCode", "bd_prevAccountType", "bd_prevAccountNumber", "groupLeaderHistory"],
  });

  if (!form) return <Modal open={open} onClose={onClose} title="..." />;

  const qrCodes = (worker?.idQr || []).map((c) => String(c || "").trim()).filter(Boolean);

  const submit = (e) => {
    e.preventDefault();
    save(null);
  };

  // `shared`: las fichas que cobraban en la cuenta anterior y cambian con
  // esta; `null` si todavía no se revisó si alguna la comparte.
  const save = async (shared) => {
    setError("");

    const rut = normalizeRut(form.rut);
    if (!validateRut(rut)) return setError("RUT inválido");
    if (!form.name.trim()) return setError("Ingresa el nombre");

    if (requireOverride && !overrideSimilar) {
      return setError("Confirma que es un trabajador distinto antes de continuar.");
    }

    const storedRut = worker?.rut || worker?.id || "";
    const rutChanged = !isCreate && rut !== normalizeRut(storedRut);
    // El id de una ficha vieja puede traer un cero que el RUT ya no usa. Al
    // guardar la ficha se deja el campo `rut` normalizado, sin contarlo como
    // cambio de RUT. El id no se toca.
    const writeRut = !isCreate && !rutChanged && (worker?.rut || "") !== rut;
    if (isCreate || rutChanged) {
      // Un rut nuevo no puede coincidir ni con el id (rut de creación) ni con
      // el campo `rut` actual de otro trabajador.
      const dup = await findWorkerByRut(rut);
      if (dup && dup.id !== worker?.id) return setError("Ya existe un trabajador con ese RUT");
      if (rutChanged) {
        const byField = await workersService.list({ wheres: [["rut", "==", rut]] });
        if (byField.some((w) => w.id !== worker.id)) return setError("Ya existe un trabajador con ese RUT");
      }
    }

    const payment = paymentOfForm(form, rut);
    if (payment.error) return setError(payment.error);
    const { bankDetails, paymentName } = payment;

    const newLeader = normalizeLeader(form.groupLeader);
    const prevLeaders = form.groupLeaderHistory || [];
    const leaderChanged = !!newLeader && newLeader !== normalizeLeader(prevLeaders[0]);
    if (leaderChanged && !existingLeaders.includes(newLeader) && !allowNewLeader) {
      return setError(
        `"${newLeader}" no está en la lista de líderes. Selecciona uno de la lista o "+ Crear nuevo líder".`,
      );
    }
    let groupLeader = prevLeaders;
    if (leaderChanged) groupLeader = [newLeader, ...prevLeaders];
    else if (!newLeader && prevLeaders.length === 0) groupLeader = [];

    const email = form.email.trim();
    const personalData = personalDataPatch(form);
    const leadsChanged = leadsGroup !== normalizeLeader(worker?.leadsGroup);

    // Si cambia su cuenta propia y otras fichas cobran en ella, primero se
    // elige cuáles cambian con ella.
    if (!isCreate && shared === null) {
      setBusy(true);
      const { value: sharers, error: sharersError } = await attempt(() => accountSharersOnChange(worker, bankDetails));
      setBusy(false);
      if (sharersError) return setError(errorText(sharersError, "No se pudo revisar quién más cobra en la cuenta"));
      if (sharers.length) return setSharedPrompt({ sharers, toCash: isCashBank(bankDetails[3]) });
    }

    setBusy(true);
    const { error: err } = await attempt(async () => {
      // Un líder nuevo entra primero a la lista de líderes.
      if (leaderChanged && !existingLeaders.includes(newLeader)) {
        const { disabled } = await ensureGroupLeaders([newLeader]);
        if (disabled.length) throw new Error(`El grupo ${newLeader} está deshabilitado en la lista de líderes`);
      }
      if (isCreate) {
        await createWorker({ rut, name: form.name });
        await workersService.update(rut, { groupLeader, idQr: [], bankDetails, paymentName, email, ...(leadsGroup ? { leadsGroup } : {}), ...personalData });
      } else {
        // `idQr` no se escribe desde la ficha: lo asigna `assignQrCode`.
        await workersService.update(worker.id, {
          // Al cambiar el rut, guarda el anterior en `rutHistory`: cada jornada
          // queda con el rut que tenía la persona ese día (`workerRut`), y el
          // historial permite encontrarlas aunque cambie más de una vez.
          ...(rutChanged
            ? {
                rut,
                rutHistory: [
                  ...new Set([
                    ...(worker?.rutHistory || []),
                    worker?.rut || worker?.id,
                  ].filter(Boolean)),
                ],
              }
            : writeRut
              ? { rut }
              : {}),
          name: toProperName(form.name),
          email,
          groupLeader,
          bankDetails,
          paymentName,
          ...(leadsChanged ? { leadsGroup } : {}),
          ...personalData,
        });
        if (shared?.length) {
          await moveSharedAccount({ owner: { ...worker, rut, name: toProperName(form.name) }, sharers: shared, bankDetails, paymentName });
        }
      }
      // Un grupo lo lidera una sola ficha: la que lo tenía lo deja.
      if (leadsChanged && previousLead) await workersService.update(previousLead.id, { leadsGroup: "" });
      onSaved?.();
    });
    if (err) setError(errorText(err, "Error al guardar"));
    setBusy(false);
    setSharedPrompt(null);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isCreate ? "Nuevo trabajador" : `Editar ${formatRutForDisplay(worker?.rut || worker?.id)}`}
      size="xl"
      busy={busy}
      dirty={dirty && !busy}
      footer={
        <>
          {error && (
            <div className="w-full rounded-md border border-[var(--color-danger)] bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">
              {error}
            </div>
          )}
          {!isCreate && worker?.id && (
            <button
              type="button"
              onClick={() => setSharing(true)}
              disabled={busy}
              title="El nombre, el RUT, la cuenta y los QR, como imagen o texto"
              className="mr-auto min-h-[36px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-sm hover:bg-[var(--color-accent-soft)] disabled:opacity-60"
            >
              🖼 Compartir
            </button>
          )}
          <ModalCloseButton className="min-h-[36px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-4 py-2 text-sm hover:bg-[var(--color-accent-soft)] disabled:opacity-60">
            Cancelar
          </ModalCloseButton>
          <button
            type="submit"
            form={formId}
            disabled={busy}
            className="min-h-[36px] rounded-md bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-[var(--color-accent-fg)] shadow-sm hover:bg-[var(--color-accent-hover)] disabled:opacity-60"
          >
            {busy ? "Guardando…" : "Guardar"}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <TextField
              label="RUT"
              required
              placeholder="12345678-K o 12345678-B"
              value={form.rut}
              onChange={(v) => setForm((f) => ({ ...f, rut: v }))}
            />
            {!isCreate && (
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                Se puede corregir (ej. de cédula extranjera provisoria a RUT definitivo).
                No afecta el historial ya registrado con el RUT anterior.
              </p>
            )}
            {isForeign && (
              <p className="mt-1 text-xs text-[var(--color-warning)]">
                RUT extranjero — no se valida con dígito verificador. Verifica datos manualmente.
              </p>
            )}
          </div>
          <TextField
            label="Nombre"
            required
            value={form.name}
            onChange={(v) => setForm((f) => ({ ...f, name: v }))}
          />
        </div>

        {showSimilarBlock && (
          <div className="rounded-lg border border-[var(--color-warning)] bg-[var(--color-warning-soft)] p-4 text-sm">
            <div className="mb-2 font-medium text-[var(--color-warning)]">
              Posibles duplicados
            </div>
            <p className="mb-3 text-[var(--color-muted)]">
              Hay trabajadores con nombre muy similar. Verifica que no estés duplicando.
            </p>
            <ul className="mb-3 space-y-1">
              {similarMatches.map((m) => (
                <li key={m.worker.id} className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--color-text)]">{m.worker.name}</span>
                  <span className="text-[var(--color-muted)]">
                    {formatRutForDisplay(m.worker.rut || m.worker.id)} · {Math.round(m.score * 100)}%
                  </span>
                </li>
              ))}
            </ul>
            {requireOverride && (
              <label className="flex items-start gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={overrideSimilar}
                  onChange={(e) => setOverrideSimilar(e.target.checked)}
                  className="mt-0.5"
                />
                <span>Confirmo que es una persona distinta y quiero crearla de todos modos.</span>
              </label>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">
              Líder de grupo
            </label>
            <select
              value={allowNewLeader ? "__NEW__" : leaderChoices.includes(normalizeLeader(form.groupLeader)) ? normalizeLeader(form.groupLeader) : ""}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "__NEW__") {
                  setAllowNewLeader(true);
                  setForm((f) => ({ ...f, groupLeader: "" }));
                } else {
                  setAllowNewLeader(false);
                  setForm((f) => ({ ...f, groupLeader: v }));
                }
              }}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm"
            >
              <option value="">— Sin líder —</option>
              {leaderChoices.map((l) => (
                <option key={l} value={l}>{existingLeaders.includes(l) ? l : `${l} (fuera de la lista)`}</option>
              ))}
              <option value="__NEW__">+ Crear nuevo líder...</option>
            </select>
            {allowNewLeader && (
              <input
                autoFocus
                value={form.groupLeader}
                onChange={(e) => setForm((f) => ({ ...f, groupLeader: e.target.value.toUpperCase() }))}
                placeholder="Nombre del nuevo líder"
                className="mt-2 w-full rounded-md border border-[var(--color-accent)] bg-[var(--color-surface)] px-3 py-2 text-sm"
              />
            )}
            <p className="mt-1 text-[10px] text-[var(--color-muted)]">
              Los de la lista de líderes. Uno nuevo se agrega a la lista al guardar: créalo solo si realmente no está.
            </p>
          </div>
          <LeadsGroupField
            value={leadsGroup}
            choices={leadChoices}
            leadable={leadable}
            previousLeadName={previousLead?.name || ""}
            onChange={(v) => setForm((f) => ({ ...f, leadsGroup: v }))}
          />
          {!isCreate && (
            <div>
              <span className="mb-1 block text-sm text-[var(--color-muted)]">IDs QR</span>
              <div className="flex min-h-[38px] flex-wrap items-center gap-1 rounded-md border border-dashed border-[var(--color-border)] px-3 py-1.5 text-sm">
                {qrCodes.length > 0 ? (
                  qrCodes.map((c) => (
                    <span key={c} className="rounded bg-[var(--color-surface-2)] px-1.5 py-0.5 font-mono text-xs">
                      {c}
                    </span>
                  ))
                ) : (
                  <span className="text-[var(--color-muted)]">—</span>
                )}
              </div>
              <p className="mt-1 text-[10px] text-[var(--color-muted)]">Solo lectura: se asignan en Cosecha QR.</p>
            </div>
          )}
          <TextField
            label="Email"
            type="email"
            value={form.email}
            onChange={(v) => setForm((f) => ({ ...f, email: v }))}
            placeholder="ejemplo@correo.com"
          />
        </div>

        <PaymentSection form={form} setForm={setForm} leaderAccount={leadsGroup && leadsGroup === normalizeLeader(form.groupLeader) ? null : leaderAccount} />

        <PersonalDataFields
          key={`personal-${worker?.id || "new"}`}
          form={form}
          onChange={(key, v) => setForm((f) => ({ ...f, [key]: v }))}
        />

        {!isCreate && worker?.id && <EmploymentHistory key={`employment-${worker.id}`} worker={worker} />}
      </form>
      {sharing && worker && <WorkerShareModal worker={worker} unsaved={dirty} onClose={() => setSharing(false)} />}
      {sharedPrompt && (
        <SharedAccountDialog
          ownerName={toProperName(form.name)}
          sharers={sharedPrompt.sharers}
          toCash={sharedPrompt.toCash}
          busy={busy}
          onSave={(chosen) => save(chosen)}
          onCancel={() => setSharedPrompt(null)}
        />
      )}
    </Modal>
  );
}
