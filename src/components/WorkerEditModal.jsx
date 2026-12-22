import { useEffect, useId, useMemo, useState } from "react";
import Modal, { ModalCloseButton } from "./Modal";
import TextField from "./TextField";
import { ensureGroupLeaders, listGroupLeaders, workersService } from "../services";
import { enabledLeaderNames } from "../utils/groupLeaders";
import { normalizeLeader } from "../utils/payroll";
import { createWorker, findWorkerByRut } from "../services/workersService";
import { formatRutForDisplay, normalizeRut, validateRut, isForeignRut } from "../utils/rutUtils";
import { toProperName } from "../utils/nameUtils";
import { findSimilarWorkers } from "../utils/similarity";
import { hasChanges } from "../utils/formChanges";
import { personalDataOf, personalDataPatch } from "../utils/workerPersonalData";
import PersonalDataFields from "./workerEditModal/PersonalDataFields";
import PaymentSection from "./workerEditModal/PaymentSection";
import EmploymentHistory from "./workerEditModal/EmploymentHistory";
import WorkerShareModal from "./workerEditModal/WorkerShareModal";
import {
  ACCOUNT_TYPE_RUT,
  DEFAULT_BANK_CODE,
  CASH_BANK_CODE,
  isCashBank,
  rutWithoutDv,
  paysToOtherPerson,
  cleanAccountNumber,
} from "../utils/banks";
import { attempt } from "../utils/attempt";
import { useValuesChanged } from "../hooks/useValuesChanged";
import { useReadSection } from "../hooks/useReadSection";
import { errorText } from "../utils/errorText";

const NO_LEADERS = [];

// `draft`: en un alta, el RUT y el nombre con que parte (`{ rut, name }`), como
// lo que se buscó sin encontrarlo.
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
  const [leaderDocs, setLeaderDocs] = useState(NO_LEADERS);
  const [sharing, setSharing] = useState(false);
  // El pie fijo del modal envía el formulario por su id.
  const formId = useId();

  if (useValuesChanged([open, worker, isCreate, draft], { onMount: true }) && open) {
    setError("");
    setSharing(false);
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
        bd_paymentRut: "",
        paymentName: "",
        bd_accountNumber: "",
        bd_accountType: ACCOUNT_TYPE_RUT,
        bd_bankCode: DEFAULT_BANK_CODE,
        ...personalDataOf(null),
      };
    } else {
      const bd = worker?.bankDetails || [];
      // Muestra el rut actual (campo `rut`), no el id, que es el rut con que
      // se creó el trabajador y no cambia. Sin campo `rut`, usa el id.
      const rut = worker?.rut || worker?.id || "";
      initial = {
        rut,
        name: worker?.name || "",
        email: worker?.email || "",
        groupLeader: worker?.groupLeader?.[0] || "",
        groupLeaderHistory: worker?.groupLeader || [],
        bd_paymentRut: bd[0] || rut,
        paymentName: worker?.paymentName || "",
        bd_accountNumber: bd[1] || rutWithoutDv(rut),
        bd_accountType: bd[2] != null ? Number(bd[2]) : ACCOUNT_TYPE_RUT,
        bd_bankCode: bd[3] || DEFAULT_BANK_CODE,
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

  // Los líderes habilitados de la lista (`groupLeader`), puesta al día al abrir.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    listGroupLeaders()
      .then((list) => { if (!cancelled) setLeaderDocs(list); })
      .catch(() => { /* sin la lista, solo se puede crear uno */ });
    return () => { cancelled = true; };
  }, [open]);
  const existingLeaders = useMemo(() => enabledLeaderNames(leaderDocs), [leaderDocs]);
  // El líder que ya tiene la ficha, aunque no esté en la lista: se puede
  // guardar la ficha sin cambiarlo.
  const currentLeader = normalizeLeader(form?.groupLeaderHistory?.[0]);
  const leaderChoices = currentLeader && !existingLeaders.includes(currentLeader) ? [...existingLeaders, currentLeader] : existingLeaders;

  const showSimilarBlock = isCreate && similarMatches.length > 0;
  const isForeign = form ? isForeignRut(form.rut) : false;
  const requireOverride = showSimilarBlock && (isForeign || similarMatches.some((m) => m.score >= 0.92));
  // Los respaldos de la cuenta al pasar a efectivo no son datos de la ficha.
  const dirty = hasChanges(baseline, form, {
    ignore: ["bd_prevBankCode", "bd_prevAccountType", "bd_prevAccountNumber", "groupLeaderHistory"],
  });

  if (!form) return <Modal open={open} onClose={onClose} title="..." />;

  const accType = Number(form.bd_accountType);
  const isCash = isCashBank(form.bd_bankCode);
  const qrCodes = (worker?.idQr || []).map((c) => String(c || "").trim()).filter(Boolean);

  const submit = async (e) => {
    e.preventDefault();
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

    // En efectivo no hay cuenta: el pago queda a nombre del trabajador, sin
    // titular.
    const payRut = isCash ? rut : normalizeRut(form.bd_paymentRut || rut);
    if (!validateRut(payRut)) return setError("RUT de pago inválido");
    const paymentName = isCash ? "" : toProperName(form.paymentName);
    if (paysToOtherPerson(rut, payRut) && !paymentName) {
      return setError("El RUT de pago es de otra persona: ingresa el nombre del titular");
    }

    // Efectivo: se guarda con bankCode "EFE" sin validar cuenta ni banco; el
    // número de cuenta queda de relleno.
    let bankCode, accNumber;
    if (isCash) {
      bankCode = CASH_BANK_CODE;
      accNumber = String(form.bd_accountNumber || "").trim() || rutWithoutDv(payRut);
    } else {
      accNumber = accType === ACCOUNT_TYPE_RUT ? rutWithoutDv(payRut) : cleanAccountNumber(form.bd_accountNumber);
      if (!accNumber) return setError("Número de cuenta requerido");
      bankCode = accType === ACCOUNT_TYPE_RUT ? DEFAULT_BANK_CODE : form.bd_bankCode;
      if (!bankCode) return setError("Selecciona el banco");
    }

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

    const bankDetails = [payRut, accNumber, accType, bankCode];
    const email = form.email.trim();
    const personalData = personalDataPatch(form);

    setBusy(true);
    const { error: err } = await attempt(async () => {
      // Un líder nuevo entra primero a la lista de líderes.
      if (leaderChanged && !existingLeaders.includes(newLeader)) {
        const { disabled } = await ensureGroupLeaders([newLeader]);
        if (disabled.length) throw new Error(`El grupo ${newLeader} está deshabilitado en la lista de líderes`);
      }
      if (isCreate) {
        await createWorker({ rut, name: form.name });
        await workersService.update(rut, { groupLeader, idQr: [], bankDetails, paymentName, email, ...personalData });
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
          ...personalData,
        });
      }
      onSaved?.();
    });
    if (err) setError(errorText(err, "Error al guardar"));
    setBusy(false);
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

        <PaymentSection form={form} setForm={setForm} />

        <PersonalDataFields
          key={`personal-${worker?.id || "new"}`}
          form={form}
          onChange={(key, v) => setForm((f) => ({ ...f, [key]: v }))}
        />

        {!isCreate && worker?.id && <EmploymentHistory key={`employment-${worker.id}`} worker={worker} />}
      </form>
      {sharing && worker && <WorkerShareModal worker={worker} unsaved={dirty} onClose={() => setSharing(false)} />}
    </Modal>
  );
}
